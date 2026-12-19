/**
 * Builds static H-1B LCA + BLS OEWS data for /john/pay.
 *
 * DOL: latest quarterly LCA Disclosure xlsx from dol.gov (CERTIFIED, full-time).
 * BLS: OEWS wage ladder via the official Public Data API (v2 if BLS_API_KEY set).
 *
 * Run: node scripts/build-john-pay-data.mjs
 */

import ExcelJS from 'exceljs'
import {mkdir, writeFile} from 'node:fs/promises'
import {createWriteStream, existsSync} from 'node:fs'
import {pipeline} from 'node:stream/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'src/data/john-pay')
const CACHE_DIR = path.join(ROOT, '.cache/john-pay')

const ANNUAL_MIN = 15_000
const ANNUAL_MAX = 2_000_000
const FILTER_DESCRIPTION =
  'Included LCA rows with CASE_STATUS exactly "Certified", FULL_TIME_POSITION "Y", and annualized base pay from WAGE_RATE_OF_PAY_FROM after converting Hour/Week/Bi-Weekly/Month to yearly (2080/52/26/12 multipliers). Excluded rows outside $15,000–$2,000,000 annual — typical data-entry outliers for full-time professional roles.'

const METROS = [
  {id: 'national', label: 'United States', areaType: 'N', areaCode: '0000000'},
  {id: 'nyc', label: 'New York metro', areaType: 'M', areaCode: '0035620'},
  {id: 'sf', label: 'San Francisco metro', areaType: 'M', areaCode: '0041860'},
  {id: 'la', label: 'Los Angeles metro', areaType: 'M', areaCode: '0031080'},
  {id: 'sea', label: 'Seattle metro', areaType: 'M', areaCode: '0042660'},
  {id: 'austin', label: 'Austin metro', areaType: 'M', areaCode: '0012420'},
  {id: 'chi', label: 'Chicago metro', areaType: 'M', areaCode: '0016980'},
  {id: 'bos', label: 'Boston metro', areaType: 'M', areaCode: '0014360'},
  {id: 'den', label: 'Denver metro', areaType: 'M', areaCode: '0019740'},
  {id: 'atl', label: 'Atlanta metro', areaType: 'M', areaCode: '0012060'},
  {id: 'dal', label: 'Dallas metro', areaType: 'M', areaCode: '0019100'},
]

const PRIORITY_SOCS = [
  ['15-1252', 'Software developers'],
  ['15-1252.00', 'Software developers'],
  ['15-1253', 'Software quality assurance analysts'],
  ['15-1254', 'Web developers'],
  ['15-2051', 'Data scientists'],
  ['15-1244', 'Network and computer systems administrators'],
  ['11-1021', 'General and operations managers'],
  ['13-2011', 'Accountants and auditors'],
  ['29-1141', 'Registered nurses'],
  ['29-1022', 'Oral and maxillofacial surgeons'],
  ['53-2012', 'Commercial pilots'],
  ['47-2111', 'Electricians'],
  ['13-1161', 'Market research analysts'],
  ['15-1211', 'Computer systems analysts'],
]

function socToOcc(soc) {
  const six = soc.replace(/\D/g, '').padStart(6, '0').slice(-6)
  return `0${six}`
}

function buildSeriesId(areaType, areaCode, soc, datatype) {
  const area = areaCode.replace(/\D/g, '').padStart(7, '0').slice(-7)
  const occ = socToOcc(soc)
  const dt = String(datatype).padStart(2, '0')
  return `OEU${areaType}${area}000000${occ}${dt}`
}

const DT = {
  emp: '01',
  p10: '11',
  p25: '12',
  median: '13',
  p75: '14',
  p90: '15',
}

function percentile(sorted, p) {
  if (!sorted.length) return 0
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  if (lo === hi) return sorted[lo]
  const w = idx - lo
  return Math.round(sorted[lo] * (1 - w) + sorted[hi] * w)
}

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function normalizeEmployerName(name) {
  return name
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.,]+$/g, '')
}

function annualizePay(amount, unit) {
  const n = Number(amount)
  if (!Number.isFinite(n) || n <= 0) return null
  switch (String(unit || '').trim()) {
    case 'Year':
      return n
    case 'Hour':
      return n * 2080
    case 'Week':
      return n * 52
    case 'Bi-Weekly':
      return n * 26
    case 'Month':
      return n * 12
    default:
      return null
  }
}

function topN(map, limit) {
  return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k]) => k)
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: {'User-Agent': 'tomvanz-john-pay-ingest/1.0 (contact: tomvanz.com)'},
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.text()
}

async function downloadFile(url, dest) {
  await mkdir(path.dirname(dest), {recursive: true})
  const res = await fetch(url, {
    headers: {'User-Agent': 'tomvanz-john-pay-ingest/1.0 (contact: tomvanz.com)'},
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  await pipeline(res.body, createWriteStream(dest))
}

async function findLatestLcaUrl() {
  const html = await fetchText('https://www.dol.gov/agencies/eta/foreign-labor/performance')
  const matches = [...html.matchAll(/https:\/\/www\.dol\.gov\/media\/LCA_Disclosure_Data_FY(\d{4})_Q(\d)\.xlsx/g)]
  if (!matches.length) throw new Error('Could not find LCA_Disclosure_Data xlsx on DOL performance page')
  matches.sort((a, b) => {
    const ya = Number(a[1])
    const yb = Number(b[1])
    if (yb !== ya) return yb - ya
    return Number(b[2]) - Number(a[2])
  })
  const best = matches[0]
  return {
    url: best[0],
    fiscalYear: Number(best[1]),
    quarter: Number(best[2]),
    label: `FY${best[1]} Q${best[2]}`,
  }
}

async function ingestLca(filePath, meta) {
  const employers = new Map()
  let totalRows = 0
  let kept = 0

  const reader = new ExcelJS.stream.xlsx.WorkbookReader(filePath, {
    sharedStrings: 'cache',
    hyperlinks: 'ignore',
    styles: 'ignore',
    worksheets: 'emit',
  })

  let headers = null
  for await (const ws of reader) {
    for await (const row of ws) {
      if (row.number === 1) {
        headers = row.values.slice(1)
        continue
      }
      totalRows++
      const val = (col) => row.values[headers.indexOf(col) + 1]
      if (val('CASE_STATUS') !== 'Certified') continue
      if (val('FULL_TIME_POSITION') !== 'Y') continue

      const annual = annualizePay(val('WAGE_RATE_OF_PAY_FROM'), val('WAGE_UNIT_OF_PAY'))
      if (annual == null || annual < ANNUAL_MIN || annual > ANNUAL_MAX) continue

      const employerRaw = val('EMPLOYER_NAME')
      const employerName = normalizeEmployerName(String(employerRaw || ''))
      if (!employerName) continue

      const id = slugify(employerName)
      const city = String(val('WORKSITE_CITY') || '').trim()
      const state = String(val('WORKSITE_STATE') || '').trim()
      const cityLabel = city && state ? `${city}, ${state}` : city || state
      const jobTitle = String(val('JOB_TITLE') || '').trim()
      const soc = String(val('SOC_CODE') || '').trim()
      const socTitle = String(val('SOC_TITLE') || '').trim()
      const roleKey = `${soc}::${jobTitle.toLowerCase()}`

      if (!employers.has(id)) {
        employers.set(id, {
          id,
          name: employerName,
          salaries: [],
          cities: new Map(),
          roles: new Map(),
        })
      }
      const emp = employers.get(id)
      emp.salaries.push(annual)
      if (cityLabel) emp.cities.set(cityLabel, (emp.cities.get(cityLabel) || 0) + 1)

      if (!emp.roles.has(roleKey)) {
        emp.roles.set(roleKey, {
          title: jobTitle,
          soc,
          socTitle,
          salaries: [],
          cities: new Map(),
        })
      }
      const role = emp.roles.get(roleKey)
      role.salaries.push(annual)
      if (cityLabel) role.cities.set(cityLabel, (role.cities.get(cityLabel) || 0) + 1)
      kept++
    }
    break
  }

  const ranked = [...employers.values()]
    .map((e) => ({e, filings: e.salaries.length}))
    .sort((a, b) => b.filings - a.filings)
    .slice(0, 550)

  const employersOut = ranked.map(({e, filings}) => {
    const sorted = [...e.salaries].sort((a, b) => a - b)
    const rolesSorted = [...e.roles.values()]
      .map((r) => {
        const rs = [...r.salaries].sort((a, b) => a - b)
        return {
          title: r.title,
          soc: r.soc,
          filings: rs.length,
          median: percentile(rs, 0.5),
          min: rs[0],
          max: rs[rs.length - 1],
          sampleCities: topN(r.cities, 2),
        }
      })
      .sort((a, b) => b.filings - a.filings)
      .slice(0, 10)

    return {
      id: e.id,
      name: e.name,
      filings,
      median: percentile(sorted, 0.5),
      p25: percentile(sorted, 0.25),
      p75: percentile(sorted, 0.75),
      topCities: topN(e.cities, 8),
      roles: rolesSorted,
    }
  })

  const jobCounts = new Map()
  for (const emp of employersOut) {
    for (const role of emp.roles) {
      const key = `${role.soc}::${role.title}`
      const prev = jobCounts.get(key)
      if (!prev) {
        jobCounts.set(key, {key, title: role.title, soc: role.soc, filings: role.filings})
      } else {
        prev.filings += role.filings
      }
    }
  }

  const searchJobs = [...jobCounts.values()].sort((a, b) => b.filings - a.filings).slice(0, 280)
  const searchCompanies = employersOut.map((e) => ({id: e.id, name: e.name, filings: e.filings}))

  const wantedCompanies = [
    'amazon',
    'google',
    'microsoft',
    'apple',
    'meta',
    'facebook',
    'jpmorgan',
    'goldman',
    'deloitte',
    'ernst',
    'accenture',
    'tesla',
    'intel',
    'oracle',
    'cognizant',
    'tata',
    'infosys',
  ]
  const starterCompanies = []
  for (const needle of wantedCompanies) {
    const hit = employersOut.find(
      (e) => e.id.includes(needle) || e.name.toLowerCase().includes(needle),
    )
    if (hit && !starterCompanies.some((c) => c.id === hit.id)) {
      starterCompanies.push({id: hit.id, label: hit.name})
    }
    if (starterCompanies.length >= 8) break
  }
  for (const e of employersOut) {
    if (starterCompanies.length >= 8) break
    if (!starterCompanies.some((c) => c.id === e.id)) {
      starterCompanies.push({id: e.id, label: e.name})
    }
  }

  const jobNeedles = [
    'software engineer',
    'software developer',
    'commercial pilot',
    'registered nurse',
    'electrician',
    'data scientist',
    'product manager',
    'financial analyst',
  ]
  const starterJobs = []
  for (const needle of jobNeedles) {
    const hit = searchJobs.find((j) => j.title.toLowerCase().includes(needle))
    if (hit && !starterJobs.some((j) => j.key === hit.key)) {
      starterJobs.push({key: hit.key, label: hit.title})
    }
    if (starterJobs.length >= 6) break
  }

  const socSet = new Set(PRIORITY_SOCS.map(([s]) => s.replace(/\D/g, '').padStart(6, '0').slice(-6)))
  for (const j of searchJobs.slice(0, 400)) {
    const six = j.soc.replace(/\D/g, '').padStart(6, '0').slice(-6)
    socSet.add(six)
    if (socSet.size >= 48) break
  }

  return {
    meta: {
      dol: {
        fiscalYear: meta.fiscalYear,
        quarter: meta.quarter,
        sourceUrl: meta.url,
        label: meta.label,
      },
      filters: {
        caseStatus: 'Certified',
        fullTimeOnly: true,
        annualSalaryRange: [ANNUAL_MIN, ANNUAL_MAX],
        description: FILTER_DESCRIPTION,
      },
      generatedAt: new Date().toISOString(),
      employerCount: employersOut.length,
    },
    search: {companies: searchCompanies, jobs: searchJobs},
    starterChips: {companies: starterCompanies, jobs: starterJobs},
    employers: employersOut,
    socCodes: [...socSet],
    stats: {totalRows, kept},
  }
}

async function blsPost(seriesids, startyear, endyear) {
  const key = process.env.BLS_API_KEY?.trim()
  const version = key ? 'v2' : 'v1'
  const body = {seriesid: seriesids, startyear, endyear}
  if (key) body.registrationkey = key
  const res = await fetch(`https://api.bls.gov/publicAPI/${version}/timeseries/data/`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`BLS HTTP ${res.status}`)
  const data = await res.json()
  if (data.status === 'REQUEST_NOT_PROCESSED' && version === 'v2') {
    return blsPost(seriesids, startyear, endyear)
  }
  return data
}

async function fetchBlsSnapshot(socSixList) {
  const occupations = {}
  for (const [soc, title] of PRIORITY_SOCS) {
    const six = soc.replace(/\D/g, '').padStart(6, '0').slice(-6)
    if (!occupations[six]) occupations[six] = {soc, title}
  }
  for (const six of socSixList) {
    if (!occupations[six]) occupations[six] = {soc: `${six.slice(0, 2)}-${six.slice(2)}`, title: ''}
  }

  const areas = Object.fromEntries(METROS.map((m) => [m.id, m]))
  const wages = {}
  const year = String(new Date().getFullYear() - 1)
  const startyear = String(Number(year) - 1)
  const endyear = year

  const seriesList = []
  for (const six of Object.keys(occupations)) {
    const soc = occupations[six].soc
    for (const metro of METROS) {
      for (const [field, dt] of Object.entries(DT)) {
        const sid = buildSeriesId(metro.areaType, metro.areaCode, soc, dt)
        seriesList.push({sid, six, metroId: metro.id, field})
      }
    }
  }

  const blsKey = process.env.BLS_API_KEY?.trim()
  let releaseYear = year
  for (let i = 0; i < seriesList.length; i += 50) {
    const chunk = seriesList.slice(i, i + 50)
    const data = await blsPost(
      chunk.map((c) => c.sid),
      startyear,
      endyear,
    )
    const byId = Object.fromEntries(
      (data.Results?.series || []).map((s) => [s.seriesID, s.data?.[0]]),
    )
    for (const entry of chunk) {
      const point = byId[entry.sid]
      if (point?.year) releaseYear = point.year
      const wageKey = `${entry.six}:${entry.metroId}`
      if (!wages[wageKey]) {
        wages[wageKey] = {p10: null, p25: null, median: null, p75: null, p90: null, employment: null}
      }
      const val = point?.value != null ? Number(point.value) : null
      if (val != null && Number.isFinite(val)) {
        if (entry.field === 'emp') wages[wageKey].employment = Math.round(val)
        else if (entry.field === 'p10') wages[wageKey].p10 = val
        else if (entry.field === 'p25') wages[wageKey].p25 = val
        else if (entry.field === 'median') wages[wageKey].median = val
        else if (entry.field === 'p75') wages[wageKey].p75 = val
        else if (entry.field === 'p90') wages[wageKey].p90 = val
      }
    }
    if (i + 50 < seriesList.length) await new Promise((r) => setTimeout(r, blsKey ? 200 : 800))
  }

  return {
    release: {
      year: releaseYear,
      period: 'A01 Annual',
      source: 'U.S. Bureau of Labor Statistics Occupational Employment and Wage Statistics (OEWS), Public Data API',
      fetchedAt: new Date().toISOString(),
    },
    occupations,
    areas,
    wages,
  }
}

async function main() {
  await mkdir(OUT_DIR, {recursive: true})
  await mkdir(CACHE_DIR, {recursive: true})

  const lcaMeta = await findLatestLcaUrl()
  console.log('LCA source:', lcaMeta.url)
  const lcaFile = path.join(CACHE_DIR, `LCA_Disclosure_Data_${lcaMeta.label.replace(' ', '_')}.xlsx`)
  if (!existsSync(lcaFile)) {
    console.log('Downloading LCA xlsx…')
    await downloadFile(lcaMeta.url, lcaFile)
  } else {
    console.log('Using cached LCA xlsx:', lcaFile)
  }

  console.log('Ingesting LCA rows…')
  const index = await ingestLca(lcaFile, lcaMeta)
  console.log('LCA:', index.stats)

  const {socCodes, ...indexJson} = index
  const indexPath = path.join(OUT_DIR, 'index.json')
  await writeFile(indexPath, JSON.stringify(indexJson))

  console.log('Fetching BLS OEWS snapshot…')
  const bls = await fetchBlsSnapshot(socCodes)
  await writeFile(path.join(OUT_DIR, 'bls-oews-snapshot.json'), JSON.stringify(bls))

  const mb = (JSON.stringify(indexJson).length + JSON.stringify(bls).length) / (1024 * 1024)
  console.log(`Wrote ${indexPath} + bls-oews-snapshot.json (~${mb.toFixed(2)} MB uncompressed index+BLS)`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})