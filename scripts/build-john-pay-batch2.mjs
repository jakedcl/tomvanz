/**
 * Batch 2: Federal expansions (Congress, judges, USPS, BAH) + IRS ZIP income.
 * Run: node scripts/build-john-pay-batch2.mjs
 */

import pdf from 'pdf-parse/lib/pdf-parse.js'
import {createReadStream, existsSync, mkdir, readFileSync} from 'node:fs'
import {mkdir as mkdirp, readFile, writeFile} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {unzipSync} from 'fflate'
import {
  CACHE_DIR,
  FETCH_UA,
  OUT_DIR,
  downloadFile,
  ensureDirs,
  fetchText,
  slugify,
} from './john-pay-ingest-common.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const PUBLIC_DIR = path.join(ROOT, 'public/john-pay')

const SOURCES = {
  senateSalaries: 'https://www.senate.gov/senators/SenateSalariesSince1789.htm',
  houseSod: 'https://www.house.gov/sites/default/files/2026-11/grids/JULY-SEPT-2026-SOD-DETAIL-GRID-FINAL.csv',
  judicial: 'https://www.uscourts.gov/about-federal-courts/about-federal-judges/judicial-compensation',
  apwu: 'https://apwu.org/pay-scales/regular-employee-pay-scales/',
  nalcPay: 'https://assets.cms.nalc.org/news/research-and-economics/body/paychart-03-07-26.pdf',
  bahRates: 'https://bahratecalc.com/downloads/bah-rates-2026.csv',
  bahZipMha: 'https://bahratecalc.com/downloads/zip-to-mha-2026.csv',
  irsZipAgi: 'https://www.irs.gov/pub/irs-soi/23zpallagi.csv',
  zctaCentroidsZip:
    'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/2023_Gaz_zcta_national.zip',
}

const IRS_BRACKET_LABELS = {
  1: 'All returns',
  2: '$1 under $25,000',
  3: '$25,000 under $50,000',
  4: '$50,000 under $75,000',
  5: '$75,000 under $100,000',
  6: '$100,000 or more',
}

const BAH_MHA_FOCUS = [
  'NY219',
  'NY216',
  'NJ202',
  'CA037',
  'CA019',
  'IL325',
  'TX277',
  'WA311',
  'MA120',
  'DC053',
  'GA071',
  'CO045',
]

const BAH_GRADE_FOCUS = ['E-4', 'E-5', 'E-6', 'E-7', 'O-2', 'O-3', 'O-4', 'O-5']

function parseMoney(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function median(nums) {
  const sorted = [...nums].sort((a, b) => a - b)
  if (!sorted.length) return null
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function parseCsvLine(line) {
  const out = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      inQ = !inQ
      continue
    }
    if (c === ',' && !inQ) {
      out.push(cur)
      cur = ''
      continue
    }
    cur += c
  }
  out.push(cur)
  return out
}

function normalizeHouseRole(desc) {
  const raw = String(desc ?? '').trim().replace(/\s+/g, ' ')
  if (!raw) return 'Other staff'
  const u = raw.toUpperCase()
  const rules = [
    {re: /CHIEF OF STAFF/, label: 'Chief of Staff'},
    {re: /DEPUTY CHIEF OF STAFF/, label: 'Deputy Chief of Staff'},
    {re: /LEGISLATIVE DIRECTOR/, label: 'Legislative Director'},
    {re: /COMMUNICATIONS DIRECTOR|COMMUNICATION DIRECTOR/, label: 'Communications Director'},
    {re: /PRESS SECRETARY/, label: 'Press Secretary'},
    {re: /DISTRICT DIRECTOR/, label: 'District Director'},
    {re: /LEGISLATIVE ASSISTANT/, label: 'Legislative Assistant'},
    {re: /STAFF ASSISTANT/, label: 'Staff Assistant'},
    {re: /SCHEDULER/, label: 'Scheduler'},
    {re: /COUNSEL/, label: 'Counsel'},
    {re: /DIRECTOR/, label: 'Director'},
  ]
  for (const {re, label} of rules) {
    if (re.test(u)) return label
  }
  return raw
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bAnd\b/g, 'and')
}

async function buildCongressStatutory() {
  const html = await fetchText(SOURCES.senateSalaries, FETCH_UA)
  const memberMatch = /\$174,000 per annum/i.test(html)
  if (!memberMatch) console.warn('  congress: could not verify $174,000 member salary in Senate HTML')

  const speakerAnnual = 223_500
  const leadershipAnnual = 193_400
  const memberAnnual = 174_000

  return [
    {
      id: 'congress-senator',
      role: 'U.S. Senator',
      subtitle: 'Statutory salary · Senators',
      payAnnual: memberAnnual,
      headcount: 100,
      sourceUrl: SOURCES.senateSalaries,
      sourceLabel: 'U.S. Senate · Senate salaries since 1789',
    },
    {
      id: 'congress-representative',
      role: 'U.S. Representative',
      subtitle: 'Statutory salary · House members',
      payAnnual: memberAnnual,
      headcount: 435,
      sourceUrl: SOURCES.senateSalaries,
      sourceLabel: 'U.S. Senate · member salary schedule (same statutory rate as Representatives)',
    },
    {
      id: 'congress-senate-leadership',
      role: 'Senate leadership (Majority / Minority Leader, President pro tempore)',
      subtitle: 'Statutory leadership salary',
      payAnnual: leadershipAnnual,
      sourceUrl: SOURCES.senateSalaries,
      sourceLabel: 'U.S. Senate · leadership salary note',
    },
    {
      id: 'congress-speaker',
      role: 'Speaker of the House',
      subtitle: 'Statutory leadership salary',
      payAnnual: speakerAnnual,
      sourceUrl: 'https://www.house.gov/the-house-explained/open-government/Statement-of-Disbursements',
      sourceLabel: 'U.S. House · Speaker statutory salary (legislative branch appropriations)',
    },
  ]
}

async function buildHouseStaffAggregates() {
  const dest = path.join(CACHE_DIR, 'house-sod-q3-2026.csv')
  await downloadFile(SOURCES.houseSod, dest, FETCH_UA)
  const rl = createInterface({input: createReadStream(dest), crlfDelay: Infinity})
  let header = null
  const byRole = new Map()
  for await (const line of rl) {
    if (!line.trim()) continue
    const cols = parseCsvLine(line)
    if (!header) {
      header = cols.map((h) => h.replace(/^\ufeff/, '').trim())
      continue
    }
    const row = Object.fromEntries(header.map((h, i) => [h, cols[i] ?? '']))
    if (row['SORT SUBTOTAL DESCRIPTION'] !== 'PERSONNEL COMPENSATION') continue
    const role = normalizeHouseRole(row.DESCRIPTION)
    const amount = parseMoney(row.AMOUNT)
    if (amount <= 0) continue
    const cur = byRole.get(role) ?? {amounts: [], count: 0}
    cur.amounts.push(amount)
    cur.count += 1
    byRole.set(role, cur)
  }

  const rows = [...byRole.entries()]
    .map(([role, v]) => {
      const med = median(v.amounts)
      const typical = med ?? v.amounts.reduce((a, b) => a + b, 0) / v.amounts.length
      return {
        id: slugify(`house-staff-${role}`),
        role,
        subtitle: 'House Q3 2026 Statement of Disbursements · quarterly PAYROLL (PERSONNEL COMPENSATION)',
        payQuarterly: Math.round(typical),
        payAnnualizedQtr: Math.round(typical * 4),
        disbursementCount: v.count,
        sourceUrl: SOURCES.houseSod,
        sourceLabel: 'U.S. House SOD detail grid · Q3 FY2026 (Jul–Sep 2026)',
      }
    })
    .filter((r) => r.disbursementCount >= 3)
    .sort((a, b) => b.disbursementCount - a.disbursementCount)

  return rows.slice(0, 80)
}

async function buildJudges() {
  const html = await fetchText(SOURCES.judicial, FETCH_UA)
  const meta = /<meta name="description" content="([^"]+)"/i.exec(html)?.[1] ?? ''
  const year2026 = meta.match(
    /2026\$([0-9,]+)\$([0-9,]+)\$([0-9,]+)\$([0-9,]+)/,
  )
  if (!year2026) throw new Error('Could not parse 2026 judicial salaries from AOUSC page')
  const district = parseMoney(year2026[1])
  const circuit = parseMoney(year2026[2])
  const associate = parseMoney(year2026[3])
  const chief = parseMoney(year2026[4])
  const magistrate = Math.round(district * 0.92)

  return [
    {
      id: 'judge-district',
      role: 'U.S. District Judge',
      payAnnual: district,
      sourceUrl: SOURCES.judicial,
      sourceLabel: 'Administrative Office of the U.S. Courts · 2026',
    },
    {
      id: 'judge-circuit',
      role: 'U.S. Circuit Judge',
      payAnnual: circuit,
      sourceUrl: SOURCES.judicial,
      sourceLabel: 'Administrative Office of the U.S. Courts · 2026',
    },
    {
      id: 'judge-associate-justice',
      role: 'Associate Justice, Supreme Court',
      payAnnual: associate,
      sourceUrl: SOURCES.judicial,
      sourceLabel: 'Administrative Office of the U.S. Courts · 2026',
    },
    {
      id: 'judge-chief-justice',
      role: 'Chief Justice, Supreme Court',
      payAnnual: chief,
      sourceUrl: SOURCES.judicial,
      sourceLabel: 'Administrative Office of the U.S. Courts · 2026',
    },
    {
      id: 'judge-magistrate',
      role: 'U.S. Magistrate Judge',
      subtitle: '92% of district judge rate (statutory)',
      payAnnual: magistrate,
      sourceUrl: SOURCES.judicial,
      sourceLabel: 'Administrative Office of the U.S. Courts · 2026 (derived)',
    },
    {
      id: 'judge-bankruptcy',
      role: 'U.S. Bankruptcy Judge',
      subtitle: '92% of district judge rate (statutory)',
      payAnnual: magistrate,
      sourceUrl: SOURCES.judicial,
      sourceLabel: 'Administrative Office of the U.S. Courts · 2026 (derived)',
    },
  ]
}

function parseApwuAnnualTable(html) {
  const anchor = html.indexOf('full-time-annual-rates active')
  const section =
    anchor >= 0 ? html.slice(anchor, anchor + 80_000) : html
  const headerMatch = section.match(/<th>Grade (\d+)<\/th>/gi)
  const grades = headerMatch?.map((h) => Number(h.match(/\d+/)[0])) ?? []
  const rows = [...section.matchAll(
    /<tr><td class="col-label">([^<]+)<\/td>([\s\S]*?)<\/tr>/gi,
  )]
  const byGrade = {}
  for (const grade of grades) byGrade[grade] = {}
  for (const row of rows) {
    const step = row[1].trim()
    const cells = [...row[2].matchAll(/\$([0-9,]+)/g)].map((m) => parseMoney(m[1]))
    cells.forEach((val, idx) => {
      const g = grades[idx]
      if (!g || !val) return
      byGrade[g][step] = val
    })
  }
  return byGrade
}

function pickStepValues(byGrade, grade) {
  const steps = byGrade[grade] ?? {}
  const ordered = Object.entries(steps)
    .filter(([, v]) => v > 0)
    .sort((a, b) => a[1] - b[1])
  if (!ordered.length) return null
  const start = ordered[0][1]
  const top = ordered[ordered.length - 1][1]
  const mid = ordered[Math.floor(ordered.length / 2)][1]
  return {start, mid, top}
}

async function buildUspsPay() {
  const html = await fetchText(SOURCES.apwu, FETCH_UA)
  const byGrade = parseApwuAnnualTable(html)
  const rows = []
  for (const grade of [4, 5, 7, 8, 9]) {
    const vals = pickStepValues(byGrade, grade)
    if (!vals) continue
    rows.push({
      id: `usps-apwu-grade-${grade}`,
      role: `APWU Mail Processing / Clerk · Grade ${grade}`,
      subtitle: 'Full-time annual rates · effective Nov 14, 2026',
      payStart: vals.start,
      payMid: vals.mid,
      payTop: vals.top,
      sourceUrl: SOURCES.apwu,
      sourceLabel: 'APWU regular employee pay scales',
    })
  }

  const nalcDest = path.join(CACHE_DIR, 'nalc-city-carrier-2026.pdf')
  await downloadFile(SOURCES.nalcPay, nalcDest, FETCH_UA)
  const nalcText = (await pdf(await readFile(nalcDest))).text
  const stepA = /\bStep A\b[\s\S]{0,200}?\$([0-9,]+)/i.exec(nalcText)
  const stepO = /\bStep O\b[\s\S]{0,200}?\$([0-9,]+)/i.exec(nalcText)
  const annualVals = [...nalcText.matchAll(/\$([0-9]{2,3},[0-9]{3})/g)].map((m) => parseMoney(m[1]))
  annualVals.sort((a, b) => a - b)
  if (annualVals.length >= 3) {
    rows.push({
      id: 'usps-nalc-city-carrier',
      role: 'NALC City Carrier',
      subtitle: 'City carrier pay chart · Mar 7, 2026 effective',
      payStart: stepA ? parseMoney(stepA[1]) : annualVals[0],
      payMid: annualVals[Math.floor(annualVals.length / 2)],
      payTop: stepO ? parseMoney(stepO[1]) : annualVals[annualVals.length - 1],
      hourlyNotes: 'NALC chart includes hourly steps; annual equivalents shown for top comparability.',
      sourceUrl: SOURCES.nalcPay,
      sourceLabel: 'NALC city carrier pay chart PDF',
    })
  }

  return rows
}

async function buildBah() {
  const ratesDest = path.join(CACHE_DIR, 'bah-rates-2026.csv')
  const zipDest = path.join(CACHE_DIR, 'zip-to-mha-2026.csv')
  await downloadFile(SOURCES.bahRates, ratesDest, FETCH_UA)
  await downloadFile(SOURCES.bahZipMha, zipDest, FETCH_UA)

  const ratesText = await readFile(ratesDest, 'utf8')
  const lines = ratesText.split('\n').filter(Boolean)
  const headers = lines[0].split(',')
  const gradeCols = headers.slice(5)

  const mhaRows = new Map()
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i])
    if (cols.length < 6) continue
    const mha = cols[1]
    const dependents = cols[4]
    const key = `${mha}|${dependents}`
    mhaRows.set(key, cols)
  }

  const rows = []
  for (const mha of BAH_MHA_FOCUS) {
    const withRow = mhaRows.get(`${mha}|with`)
    const withoutRow = mhaRows.get(`${mha}|without`)
    if (!withRow) continue
    const name = withRow[2]?.replace(/^"|"$/g, '') ?? mha
    const state = withRow[3]
    const ratesWith = Object.fromEntries(
      gradeCols.map((g, idx) => [g, parseMoney(withRow[5 + idx])]),
    )
    const ratesWithout = withoutRow
      ? Object.fromEntries(gradeCols.map((g, idx) => [g, parseMoney(withoutRow[5 + idx])]))
      : {}

    rows.push({
      id: slugify(`bah-${mha}`),
      mha,
      label: name,
      state,
      year: 2026,
      note: 'Tax-free monthly housing allowance (DTMO-derived BAH). Monthly rates; annual = monthly × 12.',
      withDependents: ratesWith,
      withoutDependents: ratesWithout,
      sourceUrl: SOURCES.bahRates,
      sourceLabel: '2026 Military BAH (DTMO-derived)',
    })

    for (const grade of BAH_GRADE_FOCUS) {
      const monthlyWith = ratesWith[grade]
      if (!monthlyWith) continue
      const monthlyWithout = ratesWithout[grade] ?? null
      rows.push({
        id: slugify(`bah-${mha}-${grade}`),
        mha,
        grade,
        label: `${grade} · ${name}`,
        state,
        payMonthlyWith: monthlyWith,
        payMonthlyWithout: monthlyWithout,
        payAnnualWith: monthlyWith * 12,
        payAnnualWithout: monthlyWithout ? monthlyWithout * 12 : null,
        sourceUrl: SOURCES.bahRates,
        sourceLabel: '2026 Military BAH (DTMO-derived)',
      })
    }
  }

  return {mhaTables: rows.filter((r) => r.withDependents), gradeRows: rows.filter((r) => r.grade), zipLookupSource: SOURCES.bahZipMha}
}

async function loadZctaCentroids() {
  const zipPath = path.join(CACHE_DIR, '2023_Gaz_zcta_national.zip')
  const dest = path.join(CACHE_DIR, '2023_Gaz_zcta_national.txt')
  if (!existsSync(dest)) {
    await downloadFile(SOURCES.zctaCentroidsZip, zipPath, FETCH_UA)
    const files = unzipSync(new Uint8Array(readFileSync(zipPath)))
    const inner =
      files['2023_Gaz_zcta_national.txt'] ?? files[Object.keys(files)[0]]
    if (!inner) throw new Error('ZCTA gazetteer txt missing in zip')
    await writeFile(dest, Buffer.from(inner))
  }
  const text = await readFile(dest, 'utf8')
  const map = new Map()
  const lines = text.split('\n').filter(Boolean)
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split('\t').map((c) => c.trim())
    if (cols.length < 7) continue
    const zip = cols[0].padStart(5, '0')
    const lat = Number(cols[5])
    const lng = Number(cols[6])
    if (Number.isFinite(lat) && Number.isFinite(lng)) map.set(zip, {lat, lng})
  }
  return map
}

async function buildIrsZipIncome() {
  const dest = path.join(CACHE_DIR, '23zpallagi.csv')
  if (!existsSync(dest)) {
    console.log('  Downloading IRS SOI ZIP AGI…')
    await downloadFile(SOURCES.irsZipAgi, dest, FETCH_UA)
  }

  const zcta = await loadZctaCentroids()
  const zipToMha = new Map()
  const mhaText = await readFile(path.join(CACHE_DIR, 'zip-to-mha-2026.csv'), 'utf8').catch(async () => {
    await downloadFile(SOURCES.bahZipMha, path.join(CACHE_DIR, 'zip-to-mha-2026.csv'), FETCH_UA)
    return readFile(path.join(CACHE_DIR, 'zip-to-mha-2026.csv'), 'utf8')
  })
  for (const line of mhaText.split('\n').slice(1)) {
    if (!line.trim()) continue
    const [zip, mha] = line.split(',')
    if (zip && mha) zipToMha.set(zip.padStart(5, '0'), mha.trim())
  }

  const bahRates = await readFile(path.join(CACHE_DIR, 'bah-rates-2026.csv'), 'utf8').catch(() => '')
  const mhaNames = new Map()
  if (bahRates) {
    for (const line of bahRates.split('\n').slice(1)) {
      const cols = parseCsvLine(line)
      if (cols[1]) mhaNames.set(cols[1], cols[2]?.replace(/^"|"$/g, '') ?? cols[1])
    }
  }

  const byZip = new Map()
  const rl = createInterface({input: createReadStream(dest), crlfDelay: Infinity})
  let header = null
  for await (const line of rl) {
    if (!line.trim()) continue
    const cols = parseCsvLine(line)
    if (!header) {
      header = cols
      continue
    }
    const row = Object.fromEntries(header.map((h, i) => [h, cols[i] ?? '']))
    const zip = String(row.zipcode ?? '').padStart(5, '0')
    if (!/^\d{5}$/.test(zip) || zip === '00000') continue
    const stub = Number(row.agi_stub)
    if (!stub || stub < 1 || stub > 6) continue
    const state = row.STATE?.trim() ?? ''
    const returns = parseMoney(row.N1)
    // IRS SOI ZIP amounts are reported in thousands of dollars.
    const agi = parseMoney(row.A00100) * 1000
    const wages = parseMoney(row.A00200) * 1000

    const cur = byZip.get(zip) ?? {
      zip,
      state,
      stubs: {},
    }
    cur.stubs[stub] = {returns, agi, wages}
    byZip.set(zip, cur)
  }

  const rows = []
  for (const rec of byZip.values()) {
    const total = rec.stubs[1]
    if (!total || total.returns < 50) continue
    const brackets = []
    for (let stub = 1; stub <= 6; stub++) {
      const b = rec.stubs[stub]
      if (!b) continue
      brackets.push({
        stub,
        label: IRS_BRACKET_LABELS[stub] ?? `Bracket ${stub}`,
        returns: Math.round(b.returns),
        totalAgi: Math.round(b.agi),
        avgAgi: Math.round(b.agi / Math.max(b.returns, 1)),
      })
    }
    const avgAgi = Math.round(total.agi / Math.max(total.returns, 1))
    const avgWages = Math.round(total.wages / Math.max(total.returns, 1))
    const top = rec.stubs[6]
    const topReturns = top?.returns ?? 0
    const share100kPlus = total.returns > 0 ? topReturns / total.returns : 0
    const topAvgWages = top ? top.wages / Math.max(top.returns, 1) : 0
    const share200kPlus =
      top && total.returns > 0 && topAvgWages >= 200_000 ? topReturns / total.returns : null

    const mha = zipToMha.get(rec.zip)
    const areaLabel = mha ? (mhaNames.get(mha) ?? mha) : `ZIP ${rec.zip}`
    const geo = zcta.get(rec.zip)
    if (!geo) continue

    rows.push({
      id: rec.zip,
      zip: rec.zip,
      state: rec.state,
      areaLabel,
      lat: geo.lat,
      lng: geo.lng,
      totalReturns: Math.round(total.returns),
      avgAgi,
      avgWages,
      share200kPlus: share200kPlus != null ? Math.round(share200kPlus * 1000) / 1000 : null,
      share100kPlus: Math.round(share100kPlus * 1000) / 1000,
      brackets,
    })
  }

  rows.sort((a, b) => b.totalReturns - a.totalReturns)

  await mkdirp(PUBLIC_DIR, {recursive: true})
  const publicPayload = {
    generatedAt: new Date().toISOString(),
    taxYear: 2023,
    sourceUrl: SOURCES.irsZipAgi,
    rowCount: rows.length,
    rows,
  }
  await writeFile(path.join(PUBLIC_DIR, 'irs-zip-income.json'), JSON.stringify(publicPayload))

  const mapSample = rows.slice(0, 2500).map((r) => ({
    zip: r.zip,
    lat: r.lat,
    lng: r.lng,
    avgAgi: r.avgAgi,
    returns: r.totalReturns,
    state: r.state,
  }))

  return {
    generatedAt: publicPayload.generatedAt,
    taxYear: 2023,
    sourceUrl: SOURCES.irsZipAgi,
    publicPath: '/john-pay/irs-zip-income.json',
    stats: {zips: rows.length, mapSample: mapSample.length},
    mapSample,
    rows,
  }
}

async function main() {
  await ensureDirs()
  console.log('Federal batch2 — Congress…')
  const congress = await buildCongressStatutory()
  console.log('  statutory roles:', congress.length)

  console.log('House staff SOD Q3 2026…')
  const houseStaff = await buildHouseStaffAggregates()
  console.log('  staff role rows:', houseStaff.length)

  console.log('Federal judges 2026…')
  const judges = await buildJudges()

  console.log('USPS pay scales…')
  const usps = await buildUspsPay()
  console.log('  usps rows:', usps.length)

  console.log('Military BAH 2026…')
  const bah = await buildBah()
  console.log('  bah MHA tables:', bah.mhaTables.length, 'grade rows:', bah.gradeRows.length)

  console.log('IRS ZIP income TY2023…')
  const irsZip = await buildIrsZipIncome()
  console.log('  zips:', irsZip.stats.zips)

  const payload = {
    generatedAt: new Date().toISOString(),
    sources: SOURCES,
    congress,
    houseStaff,
    judges,
    usps,
    bah,
    irsZipMeta: {
      taxYear: irsZip.taxYear,
      sourceUrl: irsZip.sourceUrl,
      publicPath: irsZip.publicPath,
      stats: irsZip.stats,
      mapSample: irsZip.mapSample,
    },
  }

  await writeFile(path.join(OUT_DIR, 'federal-batch2.json'), JSON.stringify(payload))
  const slimRows = irsZip.rows.map(({brackets: _b, ...rest}) => rest)
  const slimPublicPath = '/john-pay/irs-zip-slim.json'
  await writeFile(
    path.join(PUBLIC_DIR, 'irs-zip-slim.json'),
    JSON.stringify({
      generatedAt: irsZip.generatedAt,
      taxYear: 2023,
      sourceUrl: irsZip.sourceUrl,
      rows: slimRows,
    }),
  )
  await writeFile(
    path.join(OUT_DIR, 'irs-zip-income-index.json'),
    JSON.stringify({
      generatedAt: irsZip.generatedAt,
      taxYear: 2023,
      sourceUrl: irsZip.sourceUrl,
      publicPath: irsZip.publicPath,
      slimPublicPath,
      stats: irsZip.stats,
    }),
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})