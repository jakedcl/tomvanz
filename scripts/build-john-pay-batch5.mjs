/**
 * Batch 5 (Money API Phase 3): Healthcare, Schools, Politics public datasets.
 * Run: node scripts/build-john-pay-batch5.mjs
 */

import {createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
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
  socToOcc,
} from './john-pay-ingest-common.mjs'
import {HEALTHCARE_BLS_OCCUPATIONS} from './john-pay-healthcare-occupations.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')

const SOURCES = {
  cmsGeneral2024: 'https://openpaymentsdata.cms.gov/api/1/datastore/query/e6b17c6a-2534-4207-a4a1-6746a14911ff/0',
  cmsOpenPaymentsHome: 'https://openpaymentsdata.cms.gov/',
  collegeScorecardZip:
    'https://ed-public-download.scorecard.network/downloads/Most-Recent-Cohorts-Institution_11022026.zip',
  collegeScorecardHome: 'https://collegescorecard.ed.gov/data/',
  nycCfbFinancial: 'https://data.cityofnewyork.us/resource/m3tj-a2pb.json',
  nycCfbHome: 'https://data.cityofnewyork.us/City-Government/Campaign-Financial-Analysis/m3tj-a2pb',
  fecWebAll2024: 'https://www.fec.gov/files/bulk-downloads/2024/weball24.zip',
  fecBulkHome: 'https://www.fec.gov/data/browse-data/?tab=bulk-data',
  nycPayroll: 'https://data.cityofnewyork.us/resource/k397-673e.json',
  njPayrollState: 'https://data.nj.gov/resource/iqwc-r2w7.json',
}

const CMS_PROGRAM_YEAR = 2024
const SCORECARD_RELEASE_NOTE = 'College Scorecard Most Recent Cohorts (October 2026 release)'

function parseMoney(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

async function cmsQuery(params) {
  const url = `${SOURCES.cmsGeneral2024}?${new URLSearchParams(params)}`
  const res = await fetch(url, {headers: {'User-Agent': FETCH_UA, Accept: 'application/json'}})
  if (!res.ok) throw new Error(`CMS Open Payments HTTP ${res.status}`)
  return res.json()
}

async function cmsFetchAllPages(baseParams, maxPages) {
  const limit = 500
  const all = []
  for (let page = 0; page < maxPages; page++) {
    const data = await cmsQuery({...baseParams, limit: String(limit), offset: String(page * limit)})
    const batch = data.results ?? []
    if (!batch.length) break
    all.push(...batch)
    if (batch.length < limit) break
  }
  return all
}

function topAggregateByKey(rows, keyFn, sumFn, topN) {
  const map = new Map()
  for (const row of rows) {
    const key = keyFn(row)
    if (!key) continue
    const prev = map.get(key) ?? {key, total: 0, count: 0, sample: row}
    prev.total += sumFn(row)
    prev.count += 1
    map.set(key, prev)
  }
  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, topN)
}

async function buildOpenPayments() {
  console.log('CMS Open Payments (2024 program year)…')

  const nyPhysicianPages = await cmsFetchAllPages(
    {
      'conditions[0][property]': 'recipient_state',
      'conditions[0][value]': 'NY',
      'conditions[0][operator]': '=',
      'conditions[1][property]': 'covered_recipient_type',
      'conditions[1][value]': 'Covered Recipient Physician',
      'conditions[1][operator]': '=',
    },
    10,
  )
  const njPhysicianPages = await cmsFetchAllPages(
    {
      'conditions[0][property]': 'recipient_state',
      'conditions[0][value]': 'NJ',
      'conditions[0][operator]': '=',
      'conditions[1][property]': 'covered_recipient_type',
      'conditions[1][value]': 'Covered Recipient Physician',
      'conditions[1][operator]': '=',
    },
    25,
  )

  const physicianRows = topAggregateByKey(
    [...nyPhysicianPages, ...njPhysicianPages],
    (r) =>
      r.covered_recipient_profile_id
        ? `${r.covered_recipient_profile_id}|${r.covered_recipient_last_name}|${r.covered_recipient_first_name}`
        : null,
    (r) => parseMoney(r.total_amount_of_payment_usdollars),
    80,
  )

  const nyHospitalPayments = await cmsFetchAllPages(
    {
      'conditions[0][property]': 'recipient_state',
      'conditions[0][value]': 'NY',
      'conditions[0][operator]': '=',
      'conditions[1][property]': 'teaching_hospital_name',
      'conditions[1][operator]': '<>',
      'conditions[1][value]': '',
    },
    8,
  )
  const njHospitalPayments = await cmsFetchAllPages(
    {
      'conditions[0][property]': 'recipient_state',
      'conditions[0][value]': 'NJ',
      'conditions[0][operator]': '=',
      'conditions[1][property]': 'teaching_hospital_name',
      'conditions[1][operator]': '<>',
      'conditions[1][value]': '',
    },
    6,
  )

  const hospitalRows = topAggregateByKey(
    [...nyHospitalPayments, ...njHospitalPayments],
    (r) => String(r.teaching_hospital_name ?? '').trim() || null,
    (r) => parseMoney(r.total_amount_of_payment_usdollars),
    40,
  )

  const physicians = []
  const seenPhysician = new Set()

  for (const agg of physicianRows) {
    const r = agg.sample
    const id = `cms-physician-${r.covered_recipient_profile_id}`
    if (seenPhysician.has(id)) continue
    seenPhysician.add(id)
    const name = [r.covered_recipient_first_name, r.covered_recipient_last_name].filter(Boolean).join(' ')
    physicians.push({
      id,
      recipientType: 'Physician',
      name: name.trim() || 'Covered recipient physician',
      specialty: r.covered_recipient_primary_type_1 || r.covered_recipient_specialty_1 || null,
      state: r.recipient_state || null,
      city: r.recipient_city || null,
      programYear: CMS_PROGRAM_YEAR,
      totalPayments: Math.round(agg.total),
      paymentCount: agg.count,
      manufacturerSample: r.applicable_manufacturer_or_applicable_gpo_making_payment_name ?? null,
      sourceUrl: SOURCES.cmsOpenPaymentsHome,
      sourceLabel: `CMS Open Payments · General Payment Data · program year ${CMS_PROGRAM_YEAR}`,
    })
  }

  const hospitals = []
  const seenHospital = new Set()
  for (const agg of hospitalRows) {
    const r = agg.sample
    const name = String(r.teaching_hospital_name).trim()
    const base = slugify(`${name}-${r.recipient_state ?? 'us'}`)
    let id = `cms-hospital-${base}`
    let n = 2
    while (seenHospital.has(id)) {
      id = `cms-hospital-${base}-${n++}`
    }
    seenHospital.add(id)
    hospitals.push({
      id,
      recipientType: 'Teaching hospital',
      name,
      state: r.recipient_state || null,
      programYear: CMS_PROGRAM_YEAR,
      totalPayments: Math.round(agg.total),
      paymentCount: agg.count,
      manufacturerSample: r.applicable_manufacturer_or_applicable_gpo_making_payment_name ?? null,
      sourceUrl: SOURCES.cmsOpenPaymentsHome,
      sourceLabel: `CMS Open Payments · General Payment Data · program year ${CMS_PROGRAM_YEAR}`,
    })
  }

  return {
    generatedAt: new Date().toISOString(),
    programYear: CMS_PROGRAM_YEAR,
    sourceUrl: SOURCES.cmsOpenPaymentsHome,
    stats: {physicians: physicians.length, hospitals: hospitals.length},
    physicians,
    hospitals,
  }
}

async function buildHealthcareOews() {
  console.log('Healthcare BLS OEWS (NY metro + U.S.)…')
  const bls = JSON.parse(await readFile(path.join(OUT_DIR, 'bls-oews-snapshot.json'), 'utf8'))
  const releaseYear = bls.release?.year ?? 'latest'
  const rows = []

  for (const [soc, title] of HEALTHCARE_BLS_OCCUPATIONS) {
    const occ = socToOcc(soc)
    const national = bls.wages[`${occ}:national`]
    const nyc = bls.wages[`${occ}:nyc`]
    if (!national?.median && !nyc?.median) continue
    rows.push({
      id: `healthcare-bls-${occ}`,
      soc,
      title,
      programYear: releaseYear,
      usMedian: national?.median ?? null,
      usEmployment: national?.employment ?? null,
      nycMedian: nyc?.median ?? null,
      nycEmployment: nyc?.employment ?? null,
      sourceUrl: bls.release?.source ?? 'https://www.bls.gov/oes/',
      sourceLabel: `BLS OEWS · occupational employment & wages · ${releaseYear}`,
    })
  }

  if (rows.length < 10) {
    throw new Error(`Healthcare OEWS: expected >=10 occupations with wages, got ${rows.length}`)
  }

  return {
    generatedAt: new Date().toISOString(),
    programYear: releaseYear,
    sourceUrl: bls.release?.source,
    rows,
  }
}

function educatorRowFromPayroll(row, meta) {
  return {
    id: slugify(`${meta.idPrefix}-${row.agency}-${row.title}`),
    employer: row.agency,
    title: row.title,
    headcount: row.headcount,
    avgBaseSalary: row.avgBaseSalary,
    avgOvertime: row.avgOvertime ?? null,
    avgTotalPay: row.avgTotalPay ?? row.avgBaseSalary,
    programYear: meta.programYear,
    region: meta.region,
    sourceUrl: meta.sourceUrl,
    sourceLabel: meta.sourceLabel,
  }
}

async function buildEducatorPay() {
  console.log('Educator & university pay (official public payroll)…')
  const nyc = JSON.parse(await readFile(path.join(OUT_DIR, 'nyc-payroll.json'), 'utf8'))
  const nj = JSON.parse(await readFile(path.join(OUT_DIR, 'nj-payroll.json'), 'utf8'))

  const nycEducator = (nyc.rows ?? []).filter((r) => {
    const blob = `${r.agency} ${r.title}`.toUpperCase()
    if (/PEDAGOG|TEACHER|PRINCIPAL|EDUCATION|COMMUNITY COLLEGE|HUNTER COLLEGE|CUNY|DEAN|PROFESSOR/.test(blob)) {
      return true
    }
    return false
  })

  const njEducator = (nj.rows ?? []).filter((r) => {
    const blob = `${r.agency} ${r.title}`.toUpperCase()
    return /RUTGERS|UNIVERSITY|COLLEGE|EDUCATION|TEACHER|SCHOOL/.test(blob)
  })

  const nycMeta = {
    idPrefix: 'nyc-edu',
    programYear: String(nyc.fiscalYear),
    region: 'NYC',
    sourceUrl: nyc.sourceUrl ?? SOURCES.nycPayroll,
    sourceLabel: `NYC Open Data Checkbook · FY${nyc.fiscalYear} payroll aggregates`,
  }
  const njMeta = {
    idPrefix: 'nj-edu',
    programYear: nj.stateYear ?? '2026',
    region: 'NJ',
    sourceUrl: nj.sources?.state ?? SOURCES.njPayrollState,
    sourceLabel: `NJ Open Data · public payroll ${nj.stateYear}`,
  }

  const rows = [
    ...nycEducator.slice(0, 120).map((r) => educatorRowFromPayroll(r, nycMeta)),
    ...njEducator.slice(0, 60).map((r) => educatorRowFromPayroll(r, njMeta)),
  ]

  rows.sort((a, b) => (b.avgTotalPay ?? 0) - (a.avgTotalPay ?? 0))

  if (rows.length < 15) throw new Error(`Educator pay: too few rows (${rows.length})`)

  return {
    generatedAt: new Date().toISOString(),
    sources: {nyc: nycMeta.sourceUrl, nj: njMeta.sourceUrl},
    rows,
  }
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

async function buildCollegeScorecard() {
  console.log('College Scorecard institution outcomes…')
  await mkdir(CACHE_DIR, {recursive: true})
  const zipPath = await downloadFile(
    SOURCES.collegeScorecardZip,
    path.join(CACHE_DIR, 'scorecard-institutions.zip'),
    FETCH_UA,
  )
  const zipBytes = await readFile(zipPath)
  const files = unzipSync(new Uint8Array(zipBytes))
  const csvName = Object.keys(files).find((n) => /Most-Recent-Cohorts-Institution\.csv$/i.test(n))
  if (!csvName) throw new Error('College Scorecard CSV missing from zip')

  const text = Buffer.from(files[csvName]).toString('utf8')
  const lines = text.split(/\r?\n/)
  const header = parseCsvLine(lines[0])
  const idx = (name) => header.indexOf(name)
  const need = [
    'UNITID',
    'INSTNM',
    'CITY',
    'STABBR',
    'CONTROL',
    'UGDS',
    'MD_EARN_WNE_P10',
    'TUITIONFEE_IN',
    'TUITIONFEE_OUT',
    'NPT4_PUB',
    'NPT4_PRIV',
    'DEBT_MDN',
  ]
  for (const col of need) {
    if (idx(col) < 0) throw new Error(`College Scorecard missing column ${col}`)
  }

  const focusStates = new Set(['NY', 'NJ', 'CA', 'MA', 'TX', 'PA', 'IL', 'FL', 'CT', 'MD', 'VA', 'NC'])
  const rows = []
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line) continue
    const cols = parseCsvLine(line)
    const state = cols[idx('STABBR')]
    const ugds = parseMoney(cols[idx('UGDS')])
    if (!focusStates.has(state) && ugds < 15000) continue
    const earnings = parseMoney(cols[idx('MD_EARN_WNE_P10')])
    const debt = parseMoney(cols[idx('DEBT_MDN')])
  const tuitionIn = parseMoney(cols[idx('TUITIONFEE_IN')])
  const tuitionOut = parseMoney(cols[idx('TUITIONFEE_OUT')])
    const nptPub = parseMoney(cols[idx('NPT4_PUB')])
    const nptPriv = parseMoney(cols[idx('NPT4_PRIV')])
    const netPrice = nptPub || nptPriv || null
    const tuition = tuitionIn || tuitionOut || null
    if (!earnings && !tuition && !netPrice && !debt) continue

    const name = cols[idx('INSTNM')].trim()
    const unitid = cols[idx('UNITID')].trim()
    rows.push({
      id: `scorecard-${unitid}`,
      unitId: unitid,
      name,
      city: cols[idx('CITY')].trim(),
      state,
      control: cols[idx('CONTROL')].trim(),
      enrollment: ugds || null,
      medianEarnings10yr: earnings || null,
      tuitionSticker: tuition || null,
      netPrice: netPrice || null,
      medianDebt: debt || null,
      sourceUrl: SOURCES.collegeScorecardHome,
      sourceLabel: SCORECARD_RELEASE_NOTE,
    })
  }

  rows.sort((a, b) => {
    const aScore = (a.state === 'NY' || a.state === 'NJ' ? 1_000_000 : 0) + (a.enrollment ?? 0)
    const bScore = (b.state === 'NY' || b.state === 'NJ' ? 1_000_000 : 0) + (b.enrollment ?? 0)
    return bScore - aScore
  })

  const published = rows.slice(0, 180)
  if (published.length < 30) throw new Error(`College Scorecard: too few institutions (${published.length})`)

  return {
    generatedAt: new Date().toISOString(),
    releaseLabel: SCORECARD_RELEASE_NOTE,
    sourceUrl: SOURCES.collegeScorecardHome,
    stats: {exported: published.length, scanned: rows.length},
    rows: published,
  }
}

const NYC_OFFICE_LABELS = {
  '1': 'Mayor',
  '2': 'Public Advocate',
  '3': 'Comptroller',
  '4': 'Borough President',
  '5': 'City Council',
}

async function buildNycCampaignFinance() {
  console.log('NYC Campaign Finance Board totals…')
  const electionYear = '2025'
  const url = `${SOURCES.nycCfbFinancial}?$where=${encodeURIComponent(`el_cycle='${electionYear}'`)}&$limit=500`
  const res = await fetch(url, {headers: {'User-Agent': FETCH_UA}})
  if (!res.ok) throw new Error(`NYC CFB HTTP ${res.status}`)
  const raw = await res.json()

  const rows = []
  for (const r of raw) {
    const officeCode = String(r.office ?? '').trim()
    const office =
      NYC_OFFICE_LABELS[officeCode] ??
      (officeCode === 'Mayor' ? 'Mayor' : officeCode || 'Citywide office')
    const contributions = parseMoney(r.net_cntns)
    const matchFunds = parseMoney(r.match_amt)
    const publicFunds = parseMoney(r.pubfnd_pmt)
    const spending = parseMoney(r.net_expnd)
    const name = String(r.cand_name ?? '').replace(/\s*\(ID:[^)]+\).*$/, '').trim()
    if (!name) continue
    if (contributions <= 0 && publicFunds <= 0 && spending <= 0) continue
    rows.push({
      id: `nyc-cfb-${electionYear}-${slugify(name)}`,
      candidateName: name,
      electionCycle: electionYear,
      office,
      contributionsNet: contributions,
      matchingFunds: matchFunds,
      publicFundsReceived: publicFunds,
      spendingNet: spending,
      sourceUrl: SOURCES.nycCfbHome,
      sourceLabel: `NYC Campaign Finance Board · Financial Analysis · ${electionYear} election`,
    })
  }

  rows.sort((a, b) => b.contributionsNet - a.contributionsNet)

  const mayoral = rows.filter((r) => r.office === 'Mayor' || r.office === '1')
  if (!mayoral.length) {
    console.warn('  NYC CFB: no 2025 mayoral rows; including all citywide races')
  }

  const exportRows = rows.slice(0, 80)
  if (exportRows.length < 5) throw new Error(`NYC CFB: too few rows (${exportRows.length})`)

  return {
    generatedAt: new Date().toISOString(),
    electionCycle: electionYear,
    sourceUrl: SOURCES.nycCfbHome,
    rows: exportRows,
  }
}

function candidateOfficeFromId(candId) {
  const c = String(candId).toUpperCase()
  if (c.startsWith('P')) return 'President'
  if (c.startsWith('S')) return 'U.S. Senate'
  if (c.startsWith('H')) return 'U.S. House'
  return 'Federal candidate'
}

async function buildFecTotals() {
  console.log('FEC federal campaign finance totals…')
  await mkdir(CACHE_DIR, {recursive: true})
  const zipPath = await downloadFile(
    SOURCES.fecWebAll2024,
    path.join(CACHE_DIR, 'fec-weball24.zip'),
    FETCH_UA,
  )
  const zipBytes = await readFile(zipPath)
  const files = unzipSync(new Uint8Array(zipBytes))
  const txtName = Object.keys(files).find((n) => /weball24\.txt$/i.test(n))
  if (!txtName) throw new Error('weball24.txt missing in FEC bulk zip')
  const content = Buffer.from(files[txtName]).toString('utf8')

  const rows = []
  for (const line of content.split(/\r?\n/)) {
    if (!line.trim()) continue
    const p = line.split('|')
    if (p.length < 28) continue
    const candId = p[0]
    const name = p[1]
    const party = p[4]
    const receipts = parseMoney(p[5])
    const disbursements = parseMoney(p[7])
    const cashOnHand = parseMoney(p[25])
    const state = p[18]
    const coverageYear = '2024'
    const office = candidateOfficeFromId(candId)

    const isPresident = office === 'President'
    const isNyNjFederal =
      (office === 'U.S. Senate' || office === 'U.S. House') && (state === 'NY' || state === 'NJ')
    if (!isPresident && !isNyNjFederal) continue
    if (receipts < 50_000 && disbursements < 50_000 && cashOnHand < 10_000) continue

    rows.push({
      id: `fec-${candId.toLowerCase()}`,
      candidateId: candId,
      name,
      party,
      office,
      state: state || null,
      cycleYear: coverageYear,
      receiptsTotal: receipts,
      disbursementsTotal: disbursements,
      cashOnHandClose: cashOnHand,
      coverageThrough: p[27] || null,
      sourceUrl: SOURCES.fecBulkHome,
      sourceLabel: `FEC bulk · All Candidates Summary · calendar year ${coverageYear}`,
    })
  }

  rows.sort((a, b) => b.receiptsTotal - a.receiptsTotal)
  const exportRows = rows.slice(0, 120)
  if (exportRows.length < 15) throw new Error(`FEC: too few rows (${exportRows.length})`)

  return {
    generatedAt: new Date().toISOString(),
    cycleYear: '2024',
    sourceUrl: SOURCES.fecBulkHome,
    stats: {exported: exportRows.length},
    rows: exportRows,
  }
}

async function main() {
  await ensureDirs()

  const openPayments = await buildOpenPayments()
  await writeFile(path.join(OUT_DIR, 'healthcare-open-payments.json'), JSON.stringify(openPayments))
  console.log(
    '  open payments:',
    openPayments.stats.physicians,
    'physicians,',
    openPayments.stats.hospitals,
    'hospitals',
  )

  const healthcareOews = await buildHealthcareOews()
  await writeFile(path.join(OUT_DIR, 'healthcare-oews.json'), JSON.stringify(healthcareOews))
  console.log('  healthcare OEWS rows:', healthcareOews.rows.length)

  const educatorPay = await buildEducatorPay()
  await writeFile(path.join(OUT_DIR, 'schools-educator-pay.json'), JSON.stringify(educatorPay))
  console.log('  educator/university payroll rows:', educatorPay.rows.length)

  const scorecard = await buildCollegeScorecard()
  await writeFile(path.join(OUT_DIR, 'schools-college-scorecard.json'), JSON.stringify(scorecard))
  console.log('  college scorecard rows:', scorecard.rows.length)

  const nycCfb = await buildNycCampaignFinance()
  await writeFile(path.join(OUT_DIR, 'politics-nyc-cfb.json'), JSON.stringify(nycCfb))
  console.log('  NYC CFB rows:', nycCfb.rows.length)

  const fec = await buildFecTotals()
  await writeFile(path.join(OUT_DIR, 'politics-fec.json'), JSON.stringify(fec))
  console.log('  FEC rows:', fec.rows.length)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})