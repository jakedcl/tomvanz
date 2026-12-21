/**
 * Official public datasets for /john/pay (BEA RPP, NYC payroll, FedScope, nonprofits, SEC metrics).
 * Run: node scripts/build-john-pay-public-feeds.mjs
 */

import {createReadStream, existsSync, readFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {unzipSync} from 'fflate'
import {
  CACHE_DIR,
  FETCH_UA,
  METROS,
  OUT_DIR,
  SEC_USER_AGENT,
  STATE_FIPS_TO_ABBR,
  downloadFile,
  ensureDirs,
  fetchText,
  parseBeaCsvLine,
  pickLatestYearColumn,
  slugify,
} from './john-pay-ingest-common.mjs'
import {cleanNycPayrollTitle} from './john-pay-nyc-title.mjs'

const BEA_MARPP_URL = 'https://apps.bea.gov/regional/zip/MARPP.zip'
const BEA_SARPP_URL = 'https://apps.bea.gov/regional/zip/SARPP.zip'
const NYC_PAYROLL_URL = 'https://data.cityofnewyork.us/resource/k397-673e.json'
const OPM_DATASETS_URL = 'https://www.opm.gov/data/datasets/'
const PROPUBLICA_API = 'https://projects.propublica.org/nonprofits/api/v2'

const SEC_METRIC_CIKS = [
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
  {employerId: 'tesla-inc', cik: '0001318605', label: 'Tesla, Inc.'},
  {employerId: 'intel-corporation', cik: '0000050863', label: 'Intel Corporation'},
  {employerId: 'oracle-corporation', cik: '0001341439', label: 'Oracle Corporation'},
  {employerId: 'bank-of-america-corporation', cik: '0000070858', label: 'Bank of America Corporation'},
  {employerId: 'wells-fargo-and-company', cik: '0000072971', label: 'Wells Fargo & Company'},
  {employerId: 'citigroup-inc', cik: '0000831001', label: 'Citigroup Inc.'},
  {employerId: 'salesforce-inc', cik: '0001108524', label: 'Salesforce, Inc.'},
  {employerId: 'adobe-inc', cik: '0000796343', label: 'Adobe Inc.'},
  {employerId: 'cisco-systems-inc', cik: '0000858877', label: 'Cisco Systems, Inc.'},
  {employerId: 'international-business-machines-corporation', cik: '0000051143', label: 'IBM Corporation'},
  {employerId: 'costco-wholesale-corporation', cik: '0000909832', label: 'Costco Wholesale Corporation'},
  {employerId: 'home-depot-inc', cik: '0000354950', label: 'The Home Depot, Inc.'},
  {employerId: 'target-corporation', cik: '0000027419', label: 'Target Corporation'},
  {employerId: 'mcdonald-s-corporation', cik: '0000063908', label: "McDonald's Corporation"},
  {employerId: 'starbucks-corporation', cik: '0000829224', label: 'Starbucks Corporation'},
  {employerId: 'delta-air-lines-inc', cik: '0000027904', label: 'Delta Air Lines, Inc.'},
  {employerId: 'united-airlines-holdings-inc', cik: '0000100517', label: 'United Airlines Holdings, Inc.'},
  {employerId: 'southwest-airlines-co', cik: '0000092380', label: 'Southwest Airlines Co.'},
  {employerId: 'american-airlines-group-inc', cik: '0000006201', label: 'American Airlines Group Inc.'},
  {employerId: 'consolidated-edison-inc', cik: '0001047862', label: 'Consolidated Edison, Inc.'},
  {employerId: 'duke-energy-corporation', cik: '0001326160', label: 'Duke Energy Corporation'},
  {employerId: 'southern-company', cik: '0000092122', label: 'The Southern Company'},
  {employerId: 'nextera-energy-inc', cik: '0000753308', label: 'NextEra Energy, Inc.'},
  {employerId: 'exelon-corporation', cik: '0001109357', label: 'Exelon Corporation'},
  {employerId: 'pg-and-e-corporation', cik: '0001004980', label: 'PG&E Corporation'},
  {employerId: 'sempra', cik: '0001032208', label: 'Sempra'},
  {employerId: 'dominion-energy-inc', cik: '0000715957', label: 'Dominion Energy, Inc.'},
  {employerId: 'fedex-corporation', cik: '0001048911', label: 'FedEx Corporation'},
  {employerId: 'united-parcel-service-inc', cik: '0001090727', label: 'United Parcel Service, Inc.'},
  {employerId: 'boeing-company', cik: '0000012927', label: 'The Boeing Company'},
  {employerId: 'lockheed-martin-corporation', cik: '0000936468', label: 'Lockheed Martin Corporation'},
  {employerId: 'general-motors-company', cik: '0001467858', label: 'General Motors Company'},
  {employerId: 'ford-motor-company', cik: '0000037996', label: 'Ford Motor Company'},
  {employerId: 'caterpillar-inc', cik: '0000018230', label: 'Caterpillar Inc.'},
  {employerId: 'johnson-and-johnson', cik: '0000200406', label: 'Johnson & Johnson'},
  {employerId: 'pfizer-inc', cik: '0000078003', label: 'Pfizer Inc.'},
  {employerId: 'unitedhealth-group-incorporated', cik: '0000731766', label: 'UnitedHealth Group Incorporated'},
  {employerId: 'cvs-health-corporation', cik: '0000064803', label: 'CVS Health Corporation'},
  {employerId: 'berkshire-hathaway-inc', cik: '0001067983', label: 'Berkshire Hathaway Inc.'},
]

const NONPROFIT_SEARCHES = [
  'Mayo Clinic',
  'Cleveland Clinic',
  'Johns Hopkins Hospital',
  'Mass General Brigham',
  'NYU Langone Health',
  'Memorial Sloan Kettering Cancer Center',
  'New York Presbyterian Hospital',
  'UCLA Medical Center',
  'Cedars-Sinai Medical Center',
  'Mount Sinai Health System',
  'Northwestern Memorial Hospital',
  'Duke University',
  'MD Anderson',
  'Childrens Hospital of Philadelphia',
  'American Red Cross',
  'United Way Worldwide',
  'Salvation Army',
  'Goodwill Industries International',
  'Feeding America',
  'Harvard University',
  'Stanford University',
  'Massachusetts Institute of Technology',
  'Yale University',
  'Princeton University',
  'University of California Berkeley',
  'University of Michigan',
  'University of Texas at Austin',
  'University of Pennsylvania',
  'Columbia University',
  'Cornell University',
  'World Wildlife Fund',
  'Doctors Without Borders USA',
  'Habitat for Humanity International',
  'Boys and Girls Clubs of America',
  'YMCA of the USA',
  'Teach for America',
  'Planned Parenthood Federation of America',
  'St Jude Childrens Research Hospital',
  'American Cancer Society',
  'Smithsonian Institution',
  'Museum of Modern Art',
  'Metropolitan Museum of Art',
  'Kaiser Foundation Hospitals',
  'Commonwealth Fund',
  'Rockefeller Foundation',
  'Ford Foundation',
  'Gates Foundation',
  'Nature Conservancy',
  'American Heart Association',
  'Catholic Charities USA',
  'Lutheran Services in America',
  'Direct Relief',
  'Make-A-Wish Foundation',
  'ASPCA',
  'World Vision',
  'Compassion International',
  'Food For The Poor',
  'Samaritans Purse',
  'Catholic Relief Services',
  'American Heart Association',
  'Boys and Girls Clubs of America',
  'Humane Society of the United States',
  'Wounded Warrior Project',
  'Alzheimers Association',
  'American Diabetes Association',
  'Shriners Hospitals for Children',
  'Susan G Komen',
  'American Lung Association',
  'Special Olympics',
  'Mercy Corps',
  'Save the Children',
]

const NYC_TRADE_NEEDLES = [
  'ELECTRICIAN',
  'PLUMBER',
  'CARPENTER',
  'AUTO MECHANIC',
  'SANITATION',
  'ELEVATOR',
  'WELDER',
  'OILER',
]

function parseCsvLineSimple(line) {
  return line.split(',').map((s) => s.trim())
}

function parseFedCsvLine(line) {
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
      out.push(cur.trim())
      cur = ''
      continue
    }
    cur += c
  }
  out.push(cur.trim())
  return out
}

async function loadZipCsv(zipPath, innerName) {
  const bytes = readFileSync(zipPath)
  const files = unzipSync(new Uint8Array(bytes))
  const content = files[innerName]
  if (!content) throw new Error(`${innerName} missing in ${zipPath}`)
  return Buffer.from(content).toString('utf8')
}

async function buildBeaRpp() {
  const marppZip = path.join(CACHE_DIR, 'MARPP.zip')
  const sarppZip = path.join(CACHE_DIR, 'SARPP.zip')
  await downloadFile(BEA_MARPP_URL, marppZip)
  await downloadFile(BEA_SARPP_URL, sarppZip)

  const metroCsv = await loadZipCsv(marppZip, 'MARPP_MSA_2008_2025.csv')
  const stateCsv = await loadZipCsv(sarppZip, 'SARPP_STATE_2008_2025.csv')

  const metrosByCbsa = {}
  const metrosById = {}
  let year = null

  const metroLines = metroCsv.split('\n').filter(Boolean)
  const metroHeaders = parseBeaCsvLine(metroLines[0])
  year = pickLatestYearColumn(metroHeaders)
  const yearIdx = metroHeaders.indexOf(String(year))
  const cbsaSet = new Set(METROS.filter((m) => m.cbsa).map((m) => m.cbsa))

  for (let i = 1; i < metroLines.length; i++) {
    const cols = parseBeaCsvLine(metroLines[i])
    const geoFips = cols[0]?.replace(/\D/g, '')
    const lineCode = Number(cols[4])
    if (lineCode !== 1 || !geoFips || !cbsaSet.has(geoFips)) continue
    const rpp = Number(cols[yearIdx])
    if (!Number.isFinite(rpp)) continue
    metrosByCbsa[geoFips] = Math.round(rpp * 1000) / 1000
    const metro = METROS.find((m) => m.cbsa === geoFips)
    if (metro) metrosById[metro.id] = metrosByCbsa[geoFips]
  }

  const statesByAbbr = {}
  const stateLines = stateCsv.split('\n').filter(Boolean)
  const stateHeaders = parseBeaCsvLine(stateLines[0])
  if (!year) year = pickLatestYearColumn(stateHeaders)
  const stateYearIdx = stateHeaders.indexOf(String(year))

  for (let i = 1; i < stateLines.length; i++) {
    const cols = parseBeaCsvLine(stateLines[i])
    const fips = cols[0]?.replace(/\s/g, '')
    const lineCode = Number(cols[4])
    if (lineCode !== 1 || !fips) continue
    const abbr = STATE_FIPS_TO_ABBR[fips]
    if (!abbr) continue
    const rpp = Number(cols[stateYearIdx])
    if (!Number.isFinite(rpp)) continue
    statesByAbbr[abbr] = Math.round(rpp * 1000) / 1000
  }

  return {
    generatedAt: new Date().toISOString(),
    year,
    sources: {metro: BEA_MARPP_URL, state: BEA_SARPP_URL},
    metrosByCbsa,
    metrosById,
    statesByAbbr,
  }
}

async function fetchNycPayroll() {
  const params = new URLSearchParams()
  params.set(
    '$select',
    'agency_name, title_description, count(*) as headcount, avg(base_salary) as avg_base, avg(total_ot_paid) as avg_ot, avg(regular_gross_paid + total_ot_paid + total_other_pay) as avg_total',
  )
  params.set(
    '$where',
    "fiscal_year='2024' AND leave_status_as_of_june_30='ACTIVE' AND base_salary > '20000'",
  )
  params.set('$group', 'agency_name, title_description')
  params.set('$order', 'headcount DESC')
  params.set('$limit', '350')

  const url = `${NYC_PAYROLL_URL}?${params}`
  const res = await fetch(url, {headers: {'User-Agent': FETCH_UA}})
  if (!res.ok) throw new Error(`NYC payroll HTTP ${res.status}`)
  const rows = await res.json()

  const byKey = new Map()
  for (const r of rows) {
    const agency = String(r.agency_name || '').trim()
    const title = cleanNycPayrollTitle(String(r.title_description || '').trim())
    if (!agency || !title) continue
    const key = `${agency}::${title}`
    byKey.set(key, {
      agency,
      title,
      headcount: Number(r.headcount),
      avgBaseSalary: Math.round(Number(r.avg_base)),
      avgOvertime: Math.round(Number(r.avg_ot) || 0),
      avgTotalPay: Math.round(Number(r.avg_total)),
    })
  }

  for (const needle of NYC_TRADE_NEEDLES) {
    const p = new URLSearchParams()
    p.set(
      '$select',
      'agency_name, title_description, count(*) as headcount, avg(base_salary) as avg_base, avg(total_ot_paid) as avg_ot, avg(regular_gross_paid + total_ot_paid + total_other_pay) as avg_total',
    )
    p.set(
      '$where',
      `fiscal_year='2024' AND leave_status_as_of_june_30='ACTIVE' AND base_salary > '20000' AND upper(title_description) like '%${needle}%'`,
    )
    p.set('$group', 'agency_name, title_description')
    p.set('$order', 'headcount DESC')
    p.set('$limit', '5')
    const extraUrl = `${NYC_PAYROLL_URL}?${p}`
    const extraRes = await fetch(extraUrl, {headers: {'User-Agent': FETCH_UA}})
    if (!extraRes.ok) continue
    const extra = await extraRes.json()
    for (const r of extra) {
      const agency = String(r.agency_name || '').trim()
      const title = cleanNycPayrollTitle(String(r.title_description || '').trim())
      const key = `${agency}::${title}`
      if (!byKey.has(key)) {
        byKey.set(key, {
          agency,
          title,
          headcount: Number(r.headcount),
          avgBaseSalary: Math.round(Number(r.avg_base)),
          avgOvertime: Math.round(Number(r.avg_ot) || 0),
          avgTotalPay: Math.round(Number(r.avg_total)),
        })
      }
    }
  }

  const records = [...byKey.values()].sort((a, b) => b.headcount - a.headcount)
  return {
    generatedAt: new Date().toISOString(),
    fiscalYear: 2024,
    sourceUrl: NYC_PAYROLL_URL,
    filters: {
      activeOnly: true,
      minBaseSalary: 20_000,
      groupedBy: ['agency_name', 'title_description'],
    },
    rows: records,
  }
}

async function findFedScopeFactZipUrl() {
  const html = await fetchText(OPM_DATASETS_URL, SEC_USER_AGENT)
  const matches = [...html.matchAll(/href='(\/data\/datasets\/Files\/721\/[a-f0-9-]+\.zip)'/gi)]
  if (!matches.length) throw new Error('FedScope Employment Data File 1 zip not found on opm.gov')
  const rel = matches[0][1]
  return `https://www.opm.gov${rel}`
}

function loadFedLookup(zipPath, innerName, keyIdx, valIdx) {
  const text = Buffer.from(unzipSync(new Uint8Array(readFileSync(zipPath)))[innerName]).toString('utf8')
  const map = new Map()
  const lines = text.split('\n').filter(Boolean)
  for (let i = 1; i < lines.length; i++) {
    const cols = parseFedCsvLine(lines[i])
    const key = cols[keyIdx]
    const val = cols[valIdx]
    if (key && val) map.set(key, val)
  }
  return map
}

async function buildFederalPay() {
  const zipUrl = await findFedScopeFactZipUrl()
  const zipPath = path.join(CACHE_DIR, 'fedscope-factdata.zip')
  await downloadFile(zipUrl, zipPath, SEC_USER_AGENT)

  const zipBytes = readFileSync(zipPath)
  const files = unzipSync(new Uint8Array(zipBytes))
  const factName = Object.keys(files).find((n) => /^FACTDATA_.*\.TXT$/i.test(n))
  if (!factName) throw new Error('FACTDATA *.TXT missing in FedScope zip')
  const factPath = path.join(CACHE_DIR, factName)
  if (!existsSync(factPath)) {
    await writeFile(factPath, Buffer.from(files[factName]))
  }

  const agyBySub = loadFedLookup(zipPath, 'DTagy.txt', 4, 5)
  const occByCode = loadFedLookup(zipPath, 'DTocc.txt', 4, 5)

  const agg = new Map()
  const rl = createInterface({input: createReadStream(factPath), crlfDelay: Infinity})
  let header = true
  for await (const line of rl) {
    if (!line || header) {
      header = false
      continue
    }
    const cols = parseCsvLineSimple(line.replace(/\^M$/, ''))
    if (cols.length < 19) continue
    const agysub = cols[0]
    const occ = cols[6]
    const employment = Number(cols[17])
    const salary = Number(cols[18])
    if (!agysub || !occ || !Number.isFinite(employment) || employment <= 0) continue
    if (!Number.isFinite(salary) || salary < 10_000) continue
    const key = `${agysub}|${occ}`
    const prev = agg.get(key) || {employment: 0, salarySum: 0}
    prev.employment += employment
    prev.salarySum += salary * employment
    agg.set(key, prev)
  }

  const scored = [...agg.entries()]
    .map(([key, v]) => {
      const [agysub, occ] = key.split('|')
      const agencyLabel = agyBySub.get(agysub) || agysub
      const occLabel = occByCode.get(occ) || occ
      return {
        agysub,
        occ,
        agency: agencyLabel,
        occupation: occLabel,
        headcount: v.employment,
        avgSalary: Math.round(v.salarySum / v.employment),
        key,
      }
    })
    .sort((a, b) => b.headcount - a.headcount)

  const recognizable = scored.filter((r) => {
    const a = r.agency.toLowerCase()
    const o = r.occupation.toLowerCase()
    return a.length > 8 && o.length > 6 && !/^\d+$/.test(r.agency)
  })

  const byKey = new Map(recognizable.slice(0, 200).map((r) => [r.key, r]))
  const mustAgency =
    /nasa|aeronautic|space center|goddard|federal aviation|air traffic|federal bureau|internal revenue|national park|national oceanic|veterans health/i
  for (const r of scored) {
    if (r.agysub.startsWith('NN') || mustAgency.test(r.agency)) byKey.set(r.key, r)
  }
  for (const r of scored) {
    if (r.agysub.startsWith('NN')) byKey.set(r.key, {...r, agency: r.agency.replace(/\r/g, '').trim()})
  }
  const allRows = [...byKey.values()].map((r) => ({
    ...r,
    agency: String(r.agency).replace(/\r/g, '').trim(),
  }))
  const nnRows = allRows.filter((r) => r.agysub.startsWith('NN'))
  const otherRows = allRows
    .filter((r) => !r.agysub.startsWith('NN'))
    .sort((a, b) => b.headcount - a.headcount)
    .slice(0, 220)
  const rows = [...otherRows, ...nnRows].sort((a, b) => b.headcount - a.headcount)

  return {
    generatedAt: new Date().toISOString(),
    sourceZipUrl: zipUrl,
    factFile: factName,
    rows,
  }
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function propublicaSearch(name) {
  const url = `${PROPUBLICA_API}/search.json?q=${encodeURIComponent(name)}&page=0`
  const res = await fetch(url, {headers: {'User-Agent': FETCH_UA}})
  if (!res.ok) throw new Error(`ProPublica search HTTP ${res.status}`)
  const data = await res.json()
  return data.organizations?.[0] ?? null
}

async function propublicaOrg(ein) {
  const url = `${PROPUBLICA_API}/organizations/${ein}.json`
  const res = await fetch(url, {headers: {'User-Agent': FETCH_UA}})
  if (!res.ok) return null
  return res.json()
}

async function buildNonprofitPay() {
  const rows = []
  const seenEin = new Set()

  for (const query of NONPROFIT_SEARCHES) {
    try {
      const hit = await propublicaSearch(query)
      await sleep(180)
      if (!hit?.ein || seenEin.has(hit.ein)) continue
      const detail = await propublicaOrg(hit.ein)
      await sleep(180)
      if (!detail?.filings_with_data?.length) continue
      seenEin.add(hit.ein)
      const filing = detail.filings_with_data[0]
      rows.push({
        ein: hit.ein,
        strein: hit.strein ?? detail.organization?.ein,
        name: detail.organization?.name || hit.name,
        city: detail.organization?.city,
        state: detail.organization?.state,
        filingYear: filing.tax_prd_yr,
        totrevenue: filing.totrevenue,
        totfuncexpns: filing.totfuncexpns,
        compnsatncurrofcr: filing.compnsatncurrofcr,
        officerCompLabel:
          'IRS Form 990: total reported compensation of current officers, directors, trustees, and key employees',
        pdfUrl: filing.pdf_url,
        searchQuery: query,
      })
    } catch (err) {
      console.warn('Nonprofit skip', query, err.message)
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    sourceApi: PROPUBLICA_API,
    rows,
  }
}

function latestEmployeeCount(dei, gaap) {
  const block = dei?.EntityNumberOfEmployees
  if (block?.units) {
    const series = block.units.pure || block.units.employees || Object.values(block.units)[0]
    if (series?.length) {
      const sorted = [...series].sort((a, b) => (b.fy ?? 0) - (a.fy ?? 0))
      return {point: sorted[0]}
    }
  }
  return latestAnnualFact(gaap, ['EmployeeCount', 'NumberOfEmployees'])
}

function latestAnnualFact(facts, names) {
  if (!facts) return null
  for (const name of names) {
    const block = facts[name]
    if (!block?.units) continue
    const usd = block.units.USD || block.units.USDollar || block.units.shares || Object.values(block.units)[0]
    if (!usd?.length) continue
    const annual = usd
      .filter((p) => p.fp === 'FY' || p.form === '10-K')
      .sort((a, b) => (b.fy ?? 0) - (a.fy ?? 0) || String(b.filed).localeCompare(String(a.filed)))
    if (annual.length) return {name, point: annual[0]}
    const any = [...usd].sort((a, b) => String(b.filed).localeCompare(String(a.filed)))
    if (any.length) return {name, point: any[0]}
  }
  return null
}

async function secFetchJson(url) {
  await sleep(250)
  const res = await fetch(url, {
    headers: {
      'User-Agent': SEC_USER_AGENT,
      Accept: 'application/json',
    },
  })
  if (!res.ok) throw new Error(`SEC HTTP ${res.status} for ${url}`)
  return res.json()
}

async function buildSecCompanyMetrics() {
  const companies = []
  for (const target of SEC_METRIC_CIKS) {
    const cikPadded = String(target.cik).replace(/\D/g, '').padStart(10, '0')
    const employerId = target.employerId || slugify(target.label)
    try {
      const data = await secFetchJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cikPadded}.json`)
      const gaap = data.facts?.['us-gaap'] ?? {}
      const dei = data.facts?.dei ?? {}
      const rev =
        latestAnnualFact(gaap, [
          'Revenues',
          'RevenueFromContractWithCustomerExcludingAssessedTax',
          'SalesRevenueNet',
        ]) ?? null
      const net =
        latestAnnualFact(gaap, ['NetIncomeLoss', 'ProfitLoss']) ?? null
      const emp = latestEmployeeCount(dei, gaap)
      const revenue = rev?.point?.val ?? null
      const netIncome = net?.point?.val ?? null
      const employees = emp?.point?.val != null ? Math.round(Number(emp.point.val)) : null
      const revPerEmp = revenue != null && employees ? Math.round(revenue / employees) : null
      const profitPerEmp = netIncome != null && employees ? Math.round(netIncome / employees) : null
      companies.push({
        employerId,
        cik: cikPadded,
        label: target.label,
        filingYear: rev?.point?.fy ?? net?.point?.fy ?? emp?.point?.fy ?? null,
        revenue,
        netIncome,
        employees,
        revPerEmp,
        profitPerEmp,
        source: 'SEC EDGAR companyfacts (data.sec.gov)',
      })
    } catch (err) {
      console.warn('SEC metrics skip', target.label, err.message)
    }
  }

  return {
    fetchedAt: new Date().toISOString(),
    source: 'https://data.sec.gov/api/xbrl/companyfacts/',
    companies,
  }
}

async function main() {
  await ensureDirs()

  console.log('BEA regional price parities…')
  const bea = await buildBeaRpp()
  await writeFile(path.join(OUT_DIR, 'bea-rpp.json'), JSON.stringify(bea))
  console.log('  metros:', Object.keys(bea.metrosByCbsa).length, 'states:', Object.keys(bea.statesByAbbr).length)

  console.log('NYC Open Data payroll…')
  const nyc = await fetchNycPayroll()
  await writeFile(path.join(OUT_DIR, 'nyc-payroll.json'), JSON.stringify(nyc))
  console.log('  rows:', nyc.rows.length)

  console.log('OPM FedScope FACTDATA…')
  const federal = await buildFederalPay()
  await writeFile(path.join(OUT_DIR, 'federal-pay.json'), JSON.stringify(federal))
  console.log('  rows:', federal.rows.length)

  console.log('ProPublica nonprofits…')
  const nonprofits = await buildNonprofitPay()
  await writeFile(path.join(OUT_DIR, 'nonprofit-pay.json'), JSON.stringify(nonprofits))
  console.log('  rows:', nonprofits.rows.length)

  console.log('SEC companyfacts metrics…')
  const sec = await buildSecCompanyMetrics()
  await writeFile(path.join(OUT_DIR, 'sec-company-metrics.json'), JSON.stringify(sec))
  console.log('  companies:', sec.companies.length)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})