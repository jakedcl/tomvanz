/**
 * Batch 1: MTA, Port Authority, NJ payroll, NYC prevailing wages, NY State salary schedules.
 * Run: node scripts/build-john-pay-ny-nj-batch1.mjs
 */

import pdf from 'pdf-parse/lib/pdf-parse.js'
import XLSX from 'xlsx'
import {readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {
  CACHE_DIR,
  FETCH_UA,
  OUT_DIR,
  downloadFile,
  ensureDirs,
  fetchText,
  slugify,
} from './john-pay-ingest-common.mjs'
import {MTA_AGENCY_CODES, mtaAgencyLabel} from './john-pay-mta-agencies.mjs'
import {njAuthorityAgencyCard, njStateAgencyCard} from './john-pay-nj-agency-groups.mjs'

const MTA_URL = 'https://data.ny.gov/resource/kcjb-nf3e.json'
const PANYNJ_XLSX =
  'https://www.panynj.gov/content/dam/corporate/payroll-information/Q4-2025.xlsx'
const NJ_STATE_URL = 'https://data.nj.gov/resource/iqwc-r2w7.json'
const NJ_AUTH_URL = 'https://data.nj.gov/resource/kiki-imre.json'
const PREVAILING_PDF =
  'https://comptroller.nyc.gov/wp-content/uploads/2026/07/Construction_Worker_Schedule-2026-2027.pdf'
const TROOPER_URL =
  'https://oer.ny.gov/police-benevolent-association-pba-troopers-salary-schedules'
const PEF_URL = 'https://oer.ny.gov/public-employees-federation-pef-salary-schedules'
const CSEA_URL = 'https://oer.ny.gov/civil-service-employees-association-salary-schedules'

const TITLE_ROW_CAP_PER_AGENCY = 45
const NJ_STATE_YEAR = '2026'
const NJ_AUTH_YEAR = '2026'
const NJ_AUTH_QUARTER = '2'

function parseMoney(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

async function fetchSocrataPages(baseUrl, buildParams) {
  const limit = 50_000
  let offset = 0
  const all = []
  for (;;) {
    const params = buildParams(limit, offset)
    const url = `${baseUrl}?${params}`
    const res = await fetch(url, {headers: {'User-Agent': FETCH_UA}})
    if (!res.ok) throw new Error(`Socrata HTTP ${res.status}: ${url}`)
    const batch = await res.json()
    if (!batch.length) break
    all.push(...batch)
    if (batch.length < limit) break
    offset += limit
  }
  return all
}

function finalizePayrollRows(byTitle, agencyLabelFn) {
  const rows = []
  for (const [, v] of byTitle) {
    const n = v.employees
    if (n <= 0) continue
    rows.push({
      agency: agencyLabelFn(v.agency),
      agencyKey: v.agency,
      title: v.title,
      headcount: n,
      avgBaseSalary: Math.round(v.regSum / n),
      avgOvertime: Math.round(v.otSum / n),
      avgTotalPay: Math.round(v.totalSum / n),
    })
  }
  rows.sort((a, b) => b.headcount - a.headcount || a.title.localeCompare(b.title))
  return rows
}

function capRowsByAgency(rows, cap) {
  const byAgency = new Map()
  const out = []
  for (const row of rows) {
    const c = byAgency.get(row.agency) ?? 0
    if (c >= cap) continue
    byAgency.set(row.agency, c + 1)
    out.push(row)
  }
  return out
}

async function buildMtaPayroll() {
  const byTitle = new Map()
  for (const agencyCode of MTA_AGENCY_CODES) {
    console.log('  MTA agency', agencyCode, '…')
    const employeeRows = await fetchSocrataPages(MTA_URL, (limit, offset) => {
      const p = new URLSearchParams()
      p.set(
        '$select',
        [
          'paying_agency',
          'working_title',
          'name',
          'sum(regular_pay) as total_regular',
          'sum(overtime_pay) as total_ot',
          'sum(overtime_bonus_pay) as total_ot_bonus',
        ].join(', '),
      )
      p.set('$where', `balance_year='2025' AND paying_agency='${agencyCode}'`)
      p.set('$group', 'paying_agency,working_title,name')
      p.set('$limit', String(limit))
      p.set('$offset', String(offset))
      return p
    })

    for (const r of employeeRows) {
      const agency = String(r.paying_agency || '').trim()
      const title = String(r.working_title || '').trim()
      if (!agency || !title) continue
      const key = `${agency}::${title}`
      const reg = parseMoney(r.total_regular)
      const ot = parseMoney(r.total_ot) + parseMoney(r.total_ot_bonus)
      const total = reg + ot
      const cur = byTitle.get(key) ?? {
        agency,
        title,
        employees: 0,
        regSum: 0,
        otSum: 0,
        totalSum: 0,
      }
      cur.employees += 1
      cur.regSum += reg
      cur.otSum += ot
      cur.totalSum += total
      byTitle.set(key, cur)
    }
  }

  const allRows = finalizePayrollRows(byTitle, mtaAgencyLabel)
  const rawRowCount = allRows.length
  const rows = capRowsByAgency(allRows, TITLE_ROW_CAP_PER_AGENCY)
  return {
    generatedAt: new Date().toISOString(),
    balanceYear: 2025,
    sourceUrl: MTA_URL,
    filters: {balance_year: 2025, agencies: MTA_AGENCY_CODES},
    stats: {rawTitleRows: rawRowCount, exportedTitleRows: rows.length},
    rows,
  }
}

async function buildPanynjPayroll() {
  const dest = path.join(CACHE_DIR, 'panynj-q4-2025.xlsx')
  await downloadFile(PANYNJ_XLSX, dest, FETCH_UA)
  const wb = XLSX.read(await readFile(dest))
  const sheet = wb.Sheets[wb.SheetNames[0]]
  const matrix = XLSX.utils.sheet_to_json(sheet, {header: 1, defval: ''})
  const headerRow = matrix.find((row) => row[0] === 'DEPARTMENT')
  const headerIdx = matrix.indexOf(headerRow)
  if (headerIdx < 0) throw new Error('PANYNJ XLSX header row not found')
  const cols = {
    department: 0,
    title: 2,
    ytdBase: 10,
    ytdOt: 11,
    ytdTotal: 20,
  }

  const byKey = new Map()
  let sourceRows = 0
  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const row = matrix[i]
    const dept = String(row[cols.department] ?? '').trim()
    const title = String(row[cols.title] ?? '').trim()
    if (!dept || !title) continue
    sourceRows += 1
    const base = parseMoney(row[cols.ytdBase])
    const ot = parseMoney(row[cols.ytdOt])
    const total = parseMoney(row[cols.ytdTotal]) || base + ot
    const key = `${dept}::${title}`
    const cur = byKey.get(key) ?? {
      agency: dept,
      title,
      employees: 0,
      regSum: 0,
      otSum: 0,
      totalSum: 0,
    }
    cur.employees += 1
    cur.regSum += base
    cur.otSum += ot
    cur.totalSum += total
    byKey.set(key, cur)
  }

  const cardAgency = 'Port Authority of NY & NJ'
  const allRows = finalizePayrollRows(byKey, () => cardAgency)
  const rawRowCount = allRows.length
  const rows = allRows.slice(0, 350)

  return {
    generatedAt: new Date().toISOString(),
    calendarYear: 2025,
    sourceUrl: PANYNJ_XLSX,
    filters: {file: 'Q4-2025.xlsx', ytdThrough: 'Q4 2025'},
    stats: {sourceEmployeeRows: sourceRows, rawTitleRows: rawRowCount, exportedTitleRows: rows.length},
    rows,
  }
}

async function aggregateNjSocrata(baseUrl, where, agencyField, titleField, cardFn, metricFields) {
  const groups = await fetchSocrataPages(baseUrl, (limit, offset) => {
    const p = new URLSearchParams()
    p.set(
      '$select',
      [
        agencyField,
        titleField,
        ...metricFields.map((f) => `avg(${f.expr}) as ${f.alias}`),
        'count(*) as headcount',
      ].join(', '),
    )
    p.set('$where', where)
    p.set('$group', `${agencyField},${titleField}`)
    p.set('$order', 'headcount DESC')
    p.set('$limit', String(limit))
    p.set('$offset', String(offset))
    return p
  })

  const rows = []
  for (const g of groups) {
    const rawAgency = String(g[agencyField] ?? '').trim()
    const title = String(g[titleField] ?? '').trim()
    if (!rawAgency || !title || rawAgency === 'null') continue
    const agency = cardFn(rawAgency)
    const avgTotal = Math.round(Number(g.avg_total))
    const avgOt = Math.round(Number(g.avg_ot) || 0)
  const avgBase =
      g.avg_base != null && Number(g.avg_base) > 0
        ? Math.round(Number(g.avg_base))
        : Math.max(0, avgTotal - avgOt)
    rows.push({
      agency,
      agencyKey: rawAgency,
      title,
      headcount: Number(g.headcount),
      avgBaseSalary: avgBase,
      avgOvertime: avgOt,
      avgTotalPay: avgTotal,
    })
  }
  return rows
}

async function buildNjPayroll() {
  const stateWhere = `calendar_year='${NJ_STATE_YEAR}' AND record_type='MASTER'`
  console.log('  NJ state agencies…')
  const stateRows = await aggregateNjSocrata(
    NJ_STATE_URL,
    stateWhere,
    'master_department_agency_desc',
    'master_title_desc',
    njStateAgencyCard,
    [
      {expr: 'master_ytd_regular_pay', alias: 'avg_base'},
      {expr: 'master_ytd_overtime_payments', alias: 'avg_ot'},
      {expr: 'master_ytd_earnings', alias: 'avg_total'},
    ],
  )

  const authWhere = `calendar_year='${NJ_AUTH_YEAR}' AND calendar_quarter='${NJ_AUTH_QUARTER}'`
  console.log('  NJ authorities…')
  const authRows = await aggregateNjSocrata(
    NJ_AUTH_URL,
    authWhere,
    'athrty_name',
    'master_title_desc',
    njAuthorityAgencyCard,
    [
      {expr: 'ytd_earnings', alias: 'avg_total'},
      {expr: 'overtime_payments', alias: 'avg_ot'},
    ],
  )

  const merged = [...stateRows, ...authRows].sort((a, b) => b.headcount - a.headcount)
  const rawRowCount = merged.length
  const rows = capRowsByAgency(merged, TITLE_ROW_CAP_PER_AGENCY)

  return {
    generatedAt: new Date().toISOString(),
    stateYear: NJ_STATE_YEAR,
    authorityYear: NJ_AUTH_YEAR,
    sources: {state: NJ_STATE_URL, authorities: NJ_AUTH_URL},
    filters: {stateRecordType: 'MASTER', authorityYear: NJ_AUTH_YEAR},
    stats: {rawTitleRows: rawRowCount, exportedTitleRows: rows.length},
    rows,
  }
}

const PREVAILING_TRADE_PATTERNS = [
  {id: 'electrician', label: 'Electrician (Local #3)', re: /Electrician "A" \(Regular Day \/ Day Shift\)/i},
  {id: 'plumber', label: 'Plumber', re: /Plumber\s+\n\s+Effective Period:/i},
  {
    id: 'operating-engineer',
    label: 'Operating Engineer I (heavy equipment)',
    re: /Operating Engineer I\s+\n\s+Cherrypickers/i,
  },
  {id: 'oiler', label: 'Oiler I (Truck Crane)', re: /Oiler I\s+\n\s+On a Truck Crane/i},
  {
    id: 'ironworker-structural',
    label: 'Ironworker — Structural',
    re: /Iron Worker - Structural\s+\n/i,
  },
  {
    id: 'ironworker-ornamental',
    label: 'Ironworker — Ornamental',
    re: /Iron Worker - Ornamental\s+\n/i,
  },
  {id: 'carpenter', label: 'Carpenter — Building Commercial', re: /BUILDING COMMERCIAL\s+\n\s+Building Commercial/i},
  {id: 'steamfitter', label: 'Steamfitter', re: /Steamfitter\s+\n\s+Effective Period:/i},
  {id: 'sheet-metal', label: 'Sheet Metal Worker', re: /Sheet Metal Worker\s+\n\s+Effective Period:/i},
  {id: 'bricklayer', label: 'Bricklayer', re: /Bricklayer\s+\n\s+Effective Period:/i},
  {id: 'elevator', label: 'Elevator Constructor', re: /Elevator Constructor\s+\n\s+Effective Period:/i},
  {id: 'laborer', label: 'Laborer — Heavy & Highway', re: /Laborer - Heavy & Highway\s+\n/i},
]

function parseWageBlock(text, startIdx) {
  const slice = text.slice(startIdx, startIdx + 1200)
  const wageMatch = /Wage Rate per Hour:\s*(?:\n\s*)?\$([0-9]+(?:\.[0-9]{2})?)/i.exec(slice)
  const suppMatch =
    /Supplemental Benefit Rate per Hour:\s*(?:\n\s*)?\$?([0-9]+(?:\.[0-9]{2})?)/i.exec(slice)
  if (!wageMatch) return null
  const hourlyBase = parseMoney(wageMatch[1])
  const hourlySupplement = suppMatch ? parseMoney(suppMatch[1]) : 0
  const hourlyTotal = Math.round((hourlyBase + hourlySupplement) * 100) / 100
  const annualFte2080 = Math.round(hourlyTotal * 2080)
  return {hourlyBase, hourlySupplement, hourlyTotal, annualFte2080}
}

async function buildPrevailingWages() {
  const dest = path.join(CACHE_DIR, 'nyc-prevailing-wage-2026-2027.pdf')
  await downloadFile(PREVAILING_PDF, dest, FETCH_UA)
  const pdfBuf = await readFile(dest)
  const parsed = await pdf(pdfBuf)
  const text = parsed.text

  const rows = []
  for (const trade of PREVAILING_TRADE_PATTERNS) {
    const m = trade.re.exec(text)
    if (!m) {
      console.warn('  prevailing wage: pattern miss', trade.id)
      continue
    }
    const wages = parseWageBlock(text, m.index)
    if (!wages) {
      console.warn('  prevailing wage: wage block miss', trade.id)
      continue
    }
    rows.push({
      id: trade.id,
      trade: trade.label,
      ...wages,
      effectiveLabel: 'July 1, 2026 – June 30, 2027',
      scheduleLabel: 'NYC Prevailing Wage · FY2026–27',
    })
  }

  return {
    generatedAt: new Date().toISOString(),
    sourceUrl: PREVAILING_PDF,
    effectivePeriod: '2026-07-01 — 2027-06-30',
    rows,
  }
}

function parseNyOerSalaryTable(html, scheduleMeta) {
  const tables = [...html.matchAll(/<table class="table">([\s\S]*?)<\/table>/gi)]
  if (!tables.length) return []
  const withCaption = tables
    .map((m) => ({caption: /<caption>([^<]+)<\/caption>/i.exec(m[1])?.[1]?.trim() ?? '', body: m[1]}))
    .filter((t) => /step\s*1/i.test(t.body))
  const latest = (withCaption.at(-1) ?? {body: tables.at(-1)[1], caption: scheduleMeta.effectiveDate}).body
  const caption =
    (withCaption.at(-1)?.caption || /<caption>([^<]+)<\/caption>/i.exec(latest)?.[1]?.trim()) ??
    scheduleMeta.effectiveDate
  const rowMatches = [...latest.matchAll(/<tr>[\s\S]*?<\/tr>/gi)]
  const step1 = rowMatches.find((r) => /<th[^>]*>Step\s*1<\/th>/i.test(r[0]))
  const jobRate = rowMatches.find((r) =>
    /<th[^>]*>(?:Step\s*5|Job Rate|Maximum)<\/th>/i.test(r[0]),
  )
  const pickMoney = (rowHtml) => {
    const cells = [...rowHtml.matchAll(/<td[^>]*>([^<]*)<\/td>/gi)].map((m) => m[1].trim())
    const last = cells.at(-1)
    if (last && last !== 'N/A') return parseMoney(last)
    for (const c of cells) {
      if (c && c !== 'N/A' && /\$/.test(c)) return parseMoney(c)
    }
    return null
  }
  const step1Pay = step1 ? pickMoney(step1[0]) : null
  const jobRatePay = jobRate ? pickMoney(jobRate[0]) : step1Pay
  if (step1Pay == null && jobRatePay == null) return []
  return [
    {
      id: slugify(`${scheduleMeta.bargainingUnit}-${scheduleMeta.title}-${caption}`),
      title: scheduleMeta.title,
      bargainingUnit: scheduleMeta.bargainingUnit,
      effectiveDate: caption,
      step1Pay,
      jobRatePay,
      locationBand: 'All Others (statewide baseline where applicable)',
      sourceUrl: scheduleMeta.sourceUrl,
      scheduleLabel: 'Official pay scale (Step 1 – Job Rate)',
    },
  ]
}

function parseHiringJobGradeRow(html, scheduleMeta, grade = '18') {
  const tables = [...html.matchAll(/<table class="table">([\s\S]*?)<\/table>/gi)]
  for (let i = tables.length - 1; i >= 0; i--) {
    const body = tables[i][1]
    if (!/Hiring Rate/i.test(body) || !/Job Rate/i.test(body)) continue
    const caption =
      /<caption>([^<]+)/i.exec(body)?.[1]?.replace(/&nbsp;/g, ' ').trim() ?? scheduleMeta.effectiveDate
    const rowRe = new RegExp(
      `<tr><td[^>]*>\\s*${grade}\\s*</td><td[^>]*>\\$([^<]+)</td><td[^>]*>\\$([^<]+)`,
      'i',
    )
    const match = rowRe.exec(body)
    if (!match) continue
    const step1Pay = parseMoney(match[1])
    const jobRatePay = parseMoney(match[2])
    if (!step1Pay && !jobRatePay) continue
    return [
      {
        id: slugify(`${scheduleMeta.bargainingUnit}-grade-${grade}-${caption}`),
        title: `${scheduleMeta.titlePrefix} Grade ${grade}`,
        bargainingUnit: scheduleMeta.bargainingUnit,
        effectiveDate: caption.replace(/&amp;/g, '&'),
        step1Pay,
        jobRatePay,
        locationBand: 'Statewide hiring / job rate (official table)',
        sourceUrl: scheduleMeta.sourceUrl,
        scheduleLabel: 'Official pay scale (Step 1 – Job Rate)',
      },
    ]
  }
  return []
}

function parseCseaStepGradeRow(html, scheduleMeta, grade = '9') {
  const tables = [...html.matchAll(/<table class="table">([\s\S]*?)<\/table>/gi)]
  for (let i = tables.length - 1; i >= 0; i--) {
    const body = tables[i][1]
    if (!/Hiring Rate/i.test(body) || !/Job Rate/i.test(body) || !/Step 1/i.test(body)) continue
    const caption =
      /<caption>([^<]+)/i.exec(body)?.[1]?.replace(/&nbsp;/g, ' ').trim() ?? scheduleMeta.effectiveDate
    const rowRe = new RegExp(
      `<tr>[\\s\\S]*?<p[^>]*>\\s*${grade}\\s*</p>[\\s\\S]*?<p[^>]*>\\s*([0-9,]+)\\s*</p>[\\s\\S]*?<p[^>]*>\\s*([0-9,]+)\\s*</p>[\\s\\S]*?<p[^>]*>\\s*([0-9,]+)\\s*</p>`,
      'i',
    )
    const match = rowRe.exec(body)
    if (!match) continue
    const step1Pay = parseMoney(match[2])
    const jobRatePay = parseMoney(match[3])
    return [
      {
        id: slugify(`${scheduleMeta.bargainingUnit}-grade-${grade}-${caption}`),
        title: `${scheduleMeta.titlePrefix} Grade ${grade}`,
        bargainingUnit: scheduleMeta.bargainingUnit,
        effectiveDate: caption.replace(/&amp;/g, '&'),
        step1Pay,
        jobRatePay,
        locationBand: 'Statewide hiring / job rate (official table)',
        sourceUrl: scheduleMeta.sourceUrl,
        scheduleLabel: 'Official pay scale (Step 1 – Job Rate)',
      },
    ]
  }
  return []
}

async function buildNyStateSchedules() {
  const rows = []

  const trooperHtml = await fetchText(TROOPER_URL, FETCH_UA)
  rows.push(
    ...parseNyOerSalaryTable(trooperHtml, {
      title: 'State Police Trooper',
      bargainingUnit: 'PBA — Troopers (Division of State Police)',
      sourceUrl: TROOPER_URL,
      effectiveDate: '4/1/2025',
    }),
  )

  const pefHtml = await fetchText(PEF_URL, FETCH_UA)
  rows.push(
    ...parseHiringJobGradeRow(pefHtml, {
      titlePrefix: 'PEF PS&T',
      bargainingUnit: 'Public Employees Federation (PEF)',
      sourceUrl: PEF_URL,
      effectiveDate: '',
    }),
  )

  const cseaHtml = await fetchText(CSEA_URL, FETCH_UA)
  rows.push(
    ...parseCseaStepGradeRow(cseaHtml, {
      titlePrefix: 'CSEA',
      bargainingUnit: 'CSEA / AFSCME Local 1000',
      sourceUrl: CSEA_URL,
    }, '9'),
  )

  return {
    generatedAt: new Date().toISOString(),
    fiscalYears: '2025–2026',
    sources: {
      troopers: TROOPER_URL,
      pef: PEF_URL,
      csea: CSEA_URL,
      civilServiceIndex:
        'https://www.cs.ny.gov/businesssuite/Compensation/Salary-Schedules/index.cfm?nu=CSA&effdt=04/01/2026&fullScreen',
    },
    rows,
  }
}

async function main() {
  await ensureDirs()

  if (process.env.JOHN_PAY_BATCH1_NY_STATE_ONLY === '1') {
    const nyState = await buildNyStateSchedules()
    await writeFile(path.join(OUT_DIR, 'ny-state-salary-schedules.json'), JSON.stringify(nyState))
    console.log('  schedule rows:', nyState.rows.length)
    return
  }

  console.log('MTA payroll 2025…')
  const mta = await buildMtaPayroll()
  await writeFile(path.join(OUT_DIR, 'mta-payroll.json'), JSON.stringify(mta))
  console.log('  exported rows:', mta.rows.length, 'raw titles:', mta.stats.rawTitleRows)

  console.log('Port Authority Q4 2025 YTD…')
  const panynj = await buildPanynjPayroll()
  await writeFile(path.join(OUT_DIR, 'panynj-payroll.json'), JSON.stringify(panynj))
  console.log('  source employees:', panynj.stats.sourceEmployeeRows, 'exported:', panynj.rows.length)

  console.log('NJ public payroll…')
  const nj = await buildNjPayroll()
  await writeFile(path.join(OUT_DIR, 'nj-payroll.json'), JSON.stringify(nj))
  console.log('  exported rows:', nj.rows.length)

  console.log('NYC prevailing wage PDF…')
  const prevailing = await buildPrevailingWages()
  await writeFile(path.join(OUT_DIR, 'nyc-prevailing-wage.json'), JSON.stringify(prevailing))
  console.log('  trades:', prevailing.rows.length)

  console.log('NY State salary schedules…')
  const nyState = await buildNyStateSchedules()
  await writeFile(path.join(OUT_DIR, 'ny-state-salary-schedules.json'), JSON.stringify(nyState))
  console.log('  schedule rows:', nyState.rows.length)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})