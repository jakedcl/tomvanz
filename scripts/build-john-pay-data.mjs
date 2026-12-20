/**
 * Builds static H-1B LCA + BLS OEWS data for /john/pay.
 *
 * DOL: latest quarterly LCA Disclosure xlsx from dol.gov (CERTIFIED, full-time).
 * BLS: OEWS wage ladder from the official OE bulk time-series file; optional --bls-api for API top-up.
 *
 * Run: node scripts/build-john-pay-data.mjs
 */

import ExcelJS from 'exceljs'
import {unzipSync} from 'fflate'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {createWriteStream, existsSync, readFileSync} from 'node:fs'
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
  ['15-2051', 'Data scientists'],
  ['11-2021', 'Marketing managers'],
  ['13-2051', 'Financial and investment analysts'],
  ['13-1111', 'Management analysts'],
  ['53-2012', 'Commercial pilots'],
  ['53-2021', 'Air traffic controllers'],
  ['29-1213', 'Anesthesiologists'],
  ['29-1141', 'Registered nurses'],
  ['47-2111', 'Electricians'],
  ['23-1011', 'Lawyers'],
  ['15-1211', 'Computer systems analysts'],
]

const SEC_USER_AGENT = 'tomvanz john-pay/1.0 (contact@tomvanz.com)'
const SEC_PUBLIC_TARGETS = [
  {employerId: 'apple-inc', cik: '0000320193', label: 'Apple Inc.'},
  {employerId: 'amazon-com-services-llc', cik: '0001018724', label: 'Amazon.com, Inc.'},
  {employerId: 'google-llc', cik: '0001652044', label: 'Alphabet Inc.'},
  {employerId: 'microsoft-corporation', cik: '0000789019', label: 'Microsoft Corporation'},
  {employerId: 'meta-platforms-inc', cik: '0001326801', label: 'Meta Platforms, Inc.'},
  {employerId: 'nvidia-corporation', cik: '0001045810', label: 'NVIDIA Corporation'},
  {employerId: 'netflix-inc', cik: '0001065280', label: 'Netflix, Inc.'},
  {employerId: 'walmart-inc', cik: '0000104169', label: 'Walmart Inc.'},
  {employerId: 'jpmorgan-chase-and-co', cik: '0000019617', label: 'JPMorgan Chase & Co.'},
  {employerId: 'goldman-sachs-and-co-llc', cik: '0000886982', label: 'The Goldman Sachs Group, Inc.'},
]

function socToOcc(soc) {
  const digits = String(soc).replace(/\D/g, '')
  if (digits.length >= 6) return digits.slice(0, 6)
  return digits.padStart(6, '0')
}

function socDisplayFromSix(six) {
  return `${six.slice(0, 2)}-${six.slice(2)}`
}

const BLS_BULK_URL = 'https://download.bls.gov/pub/time.series/oe/oe.data.0.Current'
const BLS_FETCH_UA = 'tomvanz-john-pay-ingest/1.0 (contact@tomvanz.com)'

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

function titleCaseCity(city) {
  const raw = String(city || '')
    .trim()
    .replace(/\s+/g, ' ')
  if (!raw) return raw
  const lowerParticles = new Set(['of', 'the', 'and'])
  return raw
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((part, i) => {
      if (/^\s+$/.test(part) || part === '-') return part
      if (i > 0 && lowerParticles.has(part)) return part
      if (part.length <= 2 && /^[a-z]+$/.test(part)) return part.toUpperCase()
      return part.charAt(0).toUpperCase() + part.slice(1)
    })
    .join('')
}

function normalizeUsState(state) {
  return String(state || '')
    .trim()
    .toUpperCase()
    .slice(0, 2)
}

function normalizeCityState(city, state) {
  const st = normalizeUsState(state)
  const c = titleCaseCity(city)
  if (!c || st.length !== 2 || !/^[A-Z]{2}$/.test(st)) return null
  return {city: c, state: st, label: `${c}, ${st}`}
}

function cityMapId(city, state) {
  return `${city}-${state}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

function placeLookupKey(name, state) {
  const n = String(name || '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/\s+(CITY|TOWN|VILLAGE|CDP|BOROUGH)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  return `${n}|${normalizeUsState(state)}`
}

const METRO_CENTROIDS = {
  nyc: {lng: -74.006, lat: 40.7128},
  sf: {lng: -122.4194, lat: 37.7749},
  la: {lng: -118.2437, lat: 34.0522},
  sea: {lng: -122.3321, lat: 47.6062},
  austin: {lng: -97.7431, lat: 30.2672},
  chi: {lng: -87.6298, lat: 41.8781},
  bos: {lng: -71.0589, lat: 42.3601},
  den: {lng: -104.9903, lat: 39.7392},
  atl: {lng: -84.388, lat: 33.749},
  dal: {lng: -96.797, lat: 32.7767},
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const r = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.sqrt(a))
}

function matchMetroId(lat, lng) {
  let best = null
  let bestD = Infinity
  for (const [id, c] of Object.entries(METRO_CENTROIDS)) {
    const d = haversineKm(lat, lng, c.lat, c.lng)
    if (d < bestD && d < 130) {
      best = id
      bestD = d
    }
  }
  return best
}

async function loadGeonamesUsLookup() {
  const txtPath = path.join(CACHE_DIR, 'US.txt')
  if (!existsSync(txtPath)) {
    const zipPath = path.join(CACHE_DIR, 'US.zip')
    if (!existsSync(zipPath)) {
      console.log('Downloading GeoNames US places (free, no API key)…')
      await downloadFile('https://download.geonames.org/export/dump/US.zip', zipPath)
    }
    console.log('Extracting GeoNames US.txt…')
    const zipBytes = readFileSync(zipPath)
    const files = unzipSync(new Uint8Array(zipBytes))
    const content = files['US.txt']
    if (!content) throw new Error('GeoNames US.zip missing US.txt')
    await writeFile(txtPath, content)
  }
  const text = await readFile(txtPath, 'utf8')
  const lookup = new Map()
  for (const line of text.split('\n')) {
    if (!line) continue
    const cols = line.split('\t')
    if (cols[8] !== 'US') continue
    if (cols[6] !== 'P') continue
    const lat = Number(cols[4])
    const lng = Number(cols[5])
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const name = cols[1]
    const state = cols[10]
    const pop = Number(cols[14]) || 0
    for (const key of [placeLookupKey(name, state), placeLookupKey(name.replace(/ city$/i, ''), state)]) {
      const prev = lookup.get(key)
      if (!prev || pop > prev.pop) lookup.set(key, {lat, lng, pop})
    }
  }
  return lookup
}

function geocodeCity(lookup, city, state) {
  const keys = [
    placeLookupKey(city, state),
    placeLookupKey(city.replace(/\s+City$/i, ''), state),
    placeLookupKey(city.replace(/^St[\s.]/i, 'Saint '), state),
    placeLookupKey(city.replace(/^Mt[\s.]/i, 'Mount '), state),
  ]
  for (const key of keys) {
    const hit = lookup.get(key)
    if (hit) return hit
  }
  return null
}

function buildCitiesMap(citiesGlobal, geonameLookup) {
  const MIN_FILINGS = 5
  const out = []
  let filingRowsInMap = 0
  let geocoded = 0
  for (const agg of citiesGlobal.values()) {
    if (agg.salaries.length < MIN_FILINGS) continue
    const geo = geocodeCity(geonameLookup, agg.city, agg.state)
    if (!geo) continue
    geocoded++
    filingRowsInMap += agg.salaries.length
    const sorted = [...agg.salaries].sort((a, b) => a - b)
    const employers = [...agg.employers.entries()]
      .map(([id, e]) => {
        const s = [...e.salaries].sort((a, b) => a - b)
        return {id, name: e.name, filings: s.length, median: percentile(s, 0.5)}
      })
      .sort((a, b) => b.filings - a.filings)
    const roles = [...agg.roles.entries()]
      .map(([key, r]) => {
        const s = [...r.salaries].sort((a, b) => a - b)
        return {title: r.title, soc: r.soc, filings: s.length, median: percentile(s, 0.5), key}
      })
      .sort((a, b) => b.filings - a.filings)

    const metroId = matchMetroId(geo.lat, geo.lng)
    out.push({
      id: cityMapId(agg.city, agg.state),
      city: agg.city,
      state: agg.state,
      label: agg.label,
      lat: geo.lat,
      lng: geo.lng,
      filings: sorted.length,
      median: percentile(sorted, 0.5),
      p25: percentile(sorted, 0.25),
      p75: percentile(sorted, 0.75),
      ...(metroId ? {metroId} : {}),
      topEmployers: employers.slice(0, 8),
      topRoles: roles.slice(0, 8).map(({key: _k, ...rest}) => rest),
      employerIndex: employers.map((e) => [e.id, e.filings, e.median]),
      roleIndex: roles.map((r) => [r.key, r.filings, r.median]),
    })
  }
  out.sort((a, b) => b.filings - a.filings)
  return {
    meta: {
      generatedAt: new Date().toISOString(),
      geocodeSource: 'GeoNames US gazetteer (download.geonames.org, CC BY 4.0)',
      uniqueWorksiteCities: citiesGlobal.size,
      geocodedCities: geocoded,
      mappedCities: out.length,
      filingRowsInMap,
    },
    cities: out,
  }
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
  const citiesGlobal = new Map()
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
      const cityRaw = String(val('WORKSITE_CITY') || '').trim()
      const stateRaw = String(val('WORKSITE_STATE') || '').trim()
      const normalizedPlace = normalizeCityState(cityRaw, stateRaw)
      const cityLabel = normalizedPlace?.label ?? (cityRaw && stateRaw ? `${titleCaseCity(cityRaw)}, ${normalizeUsState(stateRaw)}` : cityRaw || stateRaw)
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

      if (normalizedPlace) {
        const cityKey = `${normalizedPlace.city.toLowerCase()}|${normalizedPlace.state}`
        if (!citiesGlobal.has(cityKey)) {
          citiesGlobal.set(cityKey, {
            city: normalizedPlace.city,
            state: normalizedPlace.state,
            label: normalizedPlace.label,
            salaries: [],
            employers: new Map(),
            roles: new Map(),
          })
        }
        const cityAgg = citiesGlobal.get(cityKey)
        cityAgg.salaries.push(annual)
        if (!cityAgg.employers.has(id)) {
          cityAgg.employers.set(id, {id, name: employerName, salaries: []})
        }
        cityAgg.employers.get(id).salaries.push(annual)
        if (!cityAgg.roles.has(roleKey)) {
          cityAgg.roles.set(roleKey, {title: jobTitle, soc, salaries: []})
        }
        cityAgg.roles.get(roleKey).salaries.push(annual)
      }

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
    const allRoles = [...e.roles.values()]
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
    const rolesSorted =
      allRoles.length < 10
        ? allRoles.slice(0, 60)
        : allRoles.filter((r) => r.filings >= 2).slice(0, 60)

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
    'data scientist',
    'product manager',
    'financial analyst',
    'commercial pilot',
    'registered nurse',
    'electrician',
    'lawyer',
    'anesthesiologist',
    'air traffic controller',
  ]
  const starterJobs = []
  const usedTitles = new Set()
  for (const needle of jobNeedles) {
    const hit = searchJobs.find((j) => {
      const t = j.title.toLowerCase()
      return t.includes(needle) && !usedTitles.has(t)
    })
    if (hit) {
      usedTitles.add(hit.title.toLowerCase())
      starterJobs.push({key: hit.key, label: hit.title})
    }
    if (starterJobs.length >= 10) break
  }
  const usedSoc = new Set(starterJobs.map((j) => socToOcc(j.key.split('::')[0] ?? j.key)))
  for (const [soc, title] of PRIORITY_SOCS) {
    if (starterJobs.length >= 10) break
    const six = socToOcc(soc)
    if (usedSoc.has(six)) continue
    const labelKey = title.toLowerCase()
    if (usedTitles.has(labelKey)) continue
    const fromSearch = searchJobs.find((j) => socToOcc(j.soc) === six)
    if (fromSearch) {
      usedTitles.add(fromSearch.title.toLowerCase())
      usedSoc.add(six)
      starterJobs.push({key: fromSearch.key, label: fromSearch.title})
      continue
    }
    usedTitles.add(labelKey)
    usedSoc.add(six)
    starterJobs.push({key: `${soc}::${title}`, label: title})
  }

  const socSet = new Set(PRIORITY_SOCS.map(([s]) => socToOcc(s)))
  for (const j of searchJobs.slice(0, 400)) {
    const six = socToOcc(j.soc)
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
    citiesGlobal,
    stats: {totalRows, kept},
  }
}

async function blsPost(seriesids, startyear, endyear, attempt = 0) {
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
  const rateLimited = (data.message ?? []).some((m) =>
    /threshold|limit|exceed|REQUEST_NOT_PROCESSED/i.test(String(m)),
  )
  if (rateLimited && attempt < 2) {
    const waitMs = key ? 1200 : 12000
    await new Promise((r) => setTimeout(r, waitMs))
    return blsPost(seriesids, startyear, endyear, attempt + 1)
  }
  return data
}

async function loadOewsBulkText() {
  const cachePath = path.join(CACHE_DIR, 'oe.data.0.Current')
  const res = await fetch(BLS_BULK_URL, {headers: {'User-Agent': BLS_FETCH_UA}})
  if (!res.ok) throw new Error(`BLS bulk HTTP ${res.status}`)
  const text = await res.text()
  await writeFile(cachePath, text)
  return text
}

async function fetchBlsSnapshot(socSixList) {
  const occupations = {}
  for (const [soc, title] of PRIORITY_SOCS) {
    const six = socToOcc(soc)
    if (!occupations[six]) occupations[six] = {soc, title}
  }
  for (const raw of socSixList ?? []) {
    const six = socToOcc(raw)
    if (!occupations[six]) {
      occupations[six] = {soc: socDisplayFromSix(six), title: socDisplayFromSix(six)}
    }
  }

  const areas = Object.fromEntries(METROS.map((m) => [m.id, m]))
  const wages = {}
  const year = String(new Date().getFullYear() - 1)
  let releaseYear = year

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

  const fieldToKey = {
    emp: 'employment',
    p10: 'p10',
    p25: 'p25',
    median: 'median',
    p75: 'p75',
    p90: 'p90',
  }

  const bySid = new Map(seriesList.map((e) => [e.sid, e]))
  console.log(`BLS OEWS bulk ingest: ${bySid.size} series for ${Object.keys(occupations).length} occupations`)
  const bulkText = await loadOewsBulkText()
  let bulkHits = 0
  for (const line of bulkText.split('\n')) {
    if (!line.startsWith('OEU')) continue
    const parts = line.split('\t')
    const sid = parts[0]?.trim()
    if (!sid || !bySid.has(sid)) continue
    const entry = bySid.get(sid)
    const pointYear = parts[1]?.trim()
    const valRaw = parts[3]?.trim()
    const val = valRaw != null && valRaw !== '' ? Number(valRaw) : null
    if (pointYear) releaseYear = pointYear
    const wageKey = `${entry.six}:${entry.metroId}`
    if (!wages[wageKey]) {
      wages[wageKey] = {p10: null, p25: null, median: null, p75: null, p90: null, employment: null}
    }
    if (val == null || !Number.isFinite(val)) continue
    bulkHits++
    const prop = fieldToKey[entry.field]
    if (prop === 'employment') wages[wageKey].employment = Math.round(val)
    else wages[wageKey][prop] = val
  }
  console.log(`BLS bulk values applied: ${bulkHits}`)

  const useApi = process.argv.includes('--bls-api')
  if (useApi) {
    const blsKey = process.env.BLS_API_KEY?.trim()
    const startyear = String(Number(year) - 1)
    const endyear = year
    const chunks = []
    for (let i = 0; i < seriesList.length; i += 50) chunks.push(seriesList.slice(i, i + 50))
    for (const chunk of chunks) {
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
        if (val == null || !Number.isFinite(val)) continue
        const prop = fieldToKey[entry.field]
        if (prop === 'employment') wages[wageKey].employment = Math.round(val)
        else if (wages[wageKey][prop] == null) wages[wageKey][prop] = val
      }
      await new Promise((r) => setTimeout(r, blsKey ? 400 : 12_000))
    }
  }

  const areaCodes = METROS.map((m) => m.areaCode)
  if (new Set(areaCodes).size !== areaCodes.length) {
    throw new Error('Duplicate BLS area codes in METROS definition')
  }

  const withMedian = Object.values(wages).filter((w) => w.median != null).length
  for (const [six, idA, idB] of [
    ['151252', 'sf', 'austin'],
    ['151252', 'sf', 'sea'],
    ['152051', 'sf', 'nyc'],
  ]) {
    const a = wages[`${six}:${idA}`]?.median
    const b = wages[`${six}:${idB}`]?.median
    if (a != null && b != null && a === b) {
      throw new Error(`BLS snapshot: identical medians for ${six} in ${idA} and ${idB} (${a})`)
    }
  }

  const requiredAnchors = [
    ['151252', 'national'],
    ['151252', 'sea'],
    ['151252', 'sf'],
    ['152051', 'sea'],
    ['152051', 'national'],
    ['291141', 'national'],
  ]
  for (const [six, metroId] of requiredAnchors) {
    const med = wages[`${six}:${metroId}`]?.median
    if (med == null) {
      throw new Error(`Missing required BLS median for SOC ${six} in ${metroId} (have ${withMedian} total medians)`)
    }
  }

  return {
    release: {
      year: releaseYear,
      period: 'A01 Annual',
      source:
        'U.S. Bureau of Labor Statistics Occupational Employment and Wage Statistics (OEWS), official OE time-series bulk file (oe.data.0.Current)',
      fetchedAt: new Date().toISOString(),
    },
    occupations,
    areas,
    wages,
  }
}

function parseUsd(raw) {
  if (raw == null) return null
  const n = Number(String(raw).replace(/,/g, ''))
  return Number.isFinite(n) ? n : null
}

function stripHtmlText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#\d+;/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
}

function parsePayRatioFromDef14a(html) {
  const txt = stripHtmlText(html)

  let m = txt.match(
    /median employee of the Company \(other than our CEO\) was \$?([\d][\d,]*)[\s\S]{0,500}annual total compensation of our CEO was \$?([\d][\d,]*)[\s\S]{0,500}ratio[\s\S]{0,160}?was ([\d,]+) to 1/i,
  )
  if (m) {
    return {
      ceoPay: parseUsd(m[2]),
      medianEmployeePay: parseUsd(m[1]),
      ratioToOne: Number(m[3].replace(/,/g, '')),
    }
  }

  const idx = Math.max(txt.toLowerCase().indexOf('pay ratio disclosure'), txt.toLowerCase().indexOf('pay ratio'))
  const window = idx >= 0 ? txt.slice(idx, idx + 14_000) : txt

  m = txt.match(
    /median compensated employee[\s\S]{0,220}?was \$?([\d][\d,]*)[\s\S]{0,350}annual total compensation[\s\S]{0,200}?was \$?([\d][\d,]*)[\s\S]{0,350}ratio[\s\S]{0,80}?(?:1-to-([\d,]+)|([\d,]+)\s*to\s*1)/i,
  )
  if (m) {
    const ratioToOne = Number((m[3] || m[4]).replace(/,/g, ''))
    return {ceoPay: parseUsd(m[2]), medianEmployeePay: parseUsd(m[1]), ratioToOne}
  }

  const ceo =
    parseUsd(window.match(/annual total compensation of our CEO was \$?([\d][\d,]*)/i)?.[1]) ??
    parseUsd(txt.match(/annual total compensation of our CEO was \$?([\d][\d,]*)/i)?.[1]) ??
    parseUsd(window.match(/CEO['\u2019]?s \d{4} annual total compensation[\s\S]{0,80}?\$?([\d][\d,]*)/i)?.[1])
  const median =
    parseUsd(window.match(/median compensated employee was \$?([\d][\d,]*)/i)?.[1]) ??
    parseUsd(txt.match(/median compensated employee[\s\S]{0,120}?was \$?([\d][\d,]*)/i)?.[1]) ??
    parseUsd(window.match(/median employee[\s\S]{0,120}?was \$?([\d][\d,]*)/i)?.[1])
  const ratioRaw =
    window.match(/ratio of these amounts is ([\d,]+)\s*to\s*1/i)?.[1] ??
    txt.match(/ratio[\s\S]{0,160}?was ([\d,]+) to 1/i)?.[1] ??
    window.match(/1-to-([\d,]+)/i)?.[1]
  const ratioToOne = ratioRaw ? Number(ratioRaw.replace(/,/g, '')) : null
  if (ceo == null || median == null || ratioToOne == null || ratioToOne <= 0) return null
  return {ceoPay: ceo, medianEmployeePay: median, ratioToOne}
}

async function secFetch(url, acceptJson) {
  await new Promise((r) => setTimeout(r, 250))
  const res = await fetch(url, {
    headers: {
      'User-Agent': SEC_USER_AGENT,
      Accept: acceptJson ? 'application/json' : 'text/html,application/xhtml+xml',
      'Accept-Encoding': 'gzip, deflate',
    },
  })
  if (!res.ok) throw new Error(`SEC HTTP ${res.status} for ${url}`)
  return acceptJson ? res.json() : res.text()
}

async function fetchLatestDef14a(cik) {
  const cikPadded = String(cik).replace(/\D/g, '').padStart(10, '0')
  const sub = await secFetch(`https://data.sec.gov/submissions/CIK${cikPadded}.json`, true)
  const recent = sub.filings?.recent
  if (!recent) return null
  for (let i = 0; i < recent.form.length; i++) {
    if (recent.form[i] === 'DEF 14A') {
      return {
        accessionNumber: recent.accessionNumber[i],
        accessionCompact: recent.accessionNumber[i].replace(/-/g, ''),
        filingDate: recent.filingDate[i],
        primaryDocument: recent.primaryDocument[i],
        cikNum: String(Number(cikPadded)),
      }
    }
  }
  return null
}

async function fetchSecPayRatios(employerIdsInIndex) {
  const out = {}
  for (const target of SEC_PUBLIC_TARGETS) {
    if (!employerIdsInIndex.has(target.employerId)) continue
    try {
      const filing = await fetchLatestDef14a(target.cik)
      if (!filing) continue
      const url = `https://www.sec.gov/Archives/edgar/data/${filing.cikNum}/${filing.accessionCompact}/${filing.primaryDocument}`
      const html = await secFetch(url, false)
      const parsed = parsePayRatioFromDef14a(html)
      if (!parsed) {
        console.warn('SEC parse miss', target.employerId)
        continue
      }
      out[target.employerId] = {
        employerId: target.employerId,
        companyName: target.label,
        filingYear: Number(filing.filingDate.slice(0, 4)),
        filingDate: filing.filingDate,
        filingUrl: url,
        ceoPay: parsed.ceoPay,
        medianEmployeePay: parsed.medianEmployeePay,
        ratioToOne: parsed.ratioToOne,
        source: 'SEC EDGAR DEF 14A proxy statement',
      }
    } catch (err) {
      console.warn('SEC skip', target.employerId, err.message)
    }
  }
  return out
}

async function main() {
  const args = new Set(process.argv.slice(2))
  const blsOnly = args.has('--bls-only')
  const secOnly = args.has('--sec-only')

  await mkdir(OUT_DIR, {recursive: true})
  await mkdir(CACHE_DIR, {recursive: true})

  if (secOnly) {
    const existing = JSON.parse(await readFile(path.join(OUT_DIR, 'index.json'), 'utf8'))
    const employerIds = new Set(existing.employers.map((e) => e.id))
    const sec = await fetchSecPayRatios(employerIds)
    await writeFile(path.join(OUT_DIR, 'sec-pay-ratios.json'), JSON.stringify({fetchedAt: new Date().toISOString(), ratios: sec}))
    console.log('SEC pay ratios:', Object.keys(sec).length)
    return
  }

  if (blsOnly) {
    const existing = JSON.parse(await readFile(path.join(OUT_DIR, 'index.json'), 'utf8'))
    const socCodes = new Set(PRIORITY_SOCS.map(([s]) => socToOcc(s)))
    for (const j of existing.search.jobs.slice(0, 400)) {
      socCodes.add(socToOcc(j.soc))
      if (socCodes.size >= 48) break
    }
    console.log('Refreshing BLS OEWS snapshot only…')
    const bls = await fetchBlsSnapshot([...socCodes])
    await writeFile(path.join(OUT_DIR, 'bls-oews-snapshot.json'), JSON.stringify(bls))
    console.log('BLS medians:', Object.values(bls.wages).filter((w) => w.median != null).length)
    return
  }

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

  const {socCodes, citiesGlobal, ...indexJson} = index
  const indexPath = path.join(OUT_DIR, 'index.json')
  await writeFile(indexPath, JSON.stringify(indexJson))

  console.log('Geocoding worksite cities for map view…')
  const geonameLookup = await loadGeonamesUsLookup()
  const citiesMap = buildCitiesMap(citiesGlobal, geonameLookup)
  await writeFile(path.join(OUT_DIR, 'cities-map.json'), JSON.stringify(citiesMap))
  console.log(
    'Cities map:',
    `${citiesMap.meta.mappedCities} geocoded metros of ${citiesMap.meta.uniqueWorksiteCities} unique worksite cities;`,
    `${citiesMap.meta.filingRowsInMap.toLocaleString('en-US')} filing rows`,
  )

  console.log('Fetching BLS OEWS snapshot…')
  const bls = await fetchBlsSnapshot(socCodes)
  await writeFile(path.join(OUT_DIR, 'bls-oews-snapshot.json'), JSON.stringify(bls))

  console.log('Fetching SEC DEF 14A pay ratios…')
  const employerIds = new Set(indexJson.employers.map((e) => e.id))
  const sec = await fetchSecPayRatios(employerIds)
  await writeFile(path.join(OUT_DIR, 'sec-pay-ratios.json'), JSON.stringify({fetchedAt: new Date().toISOString(), ratios: sec}))

  const mb = (JSON.stringify(indexJson).length + JSON.stringify(bls).length) / (1024 * 1024)
  console.log(`Wrote ${indexPath} + bls-oews-snapshot.json (~${mb.toFixed(2)} MB uncompressed index+BLS)`)
  console.log(`SEC pay ratios: ${Object.keys(sec).length} companies`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})