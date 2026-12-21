/**
 * Batch 3: SEC executive pay (ECD CY2025), union scales, optional NJ prevailing, pro sports contracts.
 * Run: node scripts/build-john-pay-batch3.mjs
 */

import pdf from 'pdf-parse/lib/pdf-parse.js'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {asyncBufferFromFile, parquetReadObjects} from 'hyparquet'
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

const SEC_ECD_UA = 'tomvanz-pay-explorer jake@dcldev.com'
const SEC_ECD_FRAME = 'https://data.sec.gov/api/xbrl/frames/ecd/PeoTotalCompAmt/USD/CY2025.json'

const SOURCES = {
  secEcd: SEC_ECD_FRAME,
  fdnyFirefighter: 'https://www.joinfdny.com/careers/firefighter/',
  upsProgression:
    'https://teamster.org/wp-content/uploads/2023/07/2023-UPS-Tentative-Agreement_Progression-and-Mileage-Rates.pdf',
  uawGmHourlyHighlighter:
    'https://actionnetwork.org/user_files/user_files/000/099/154/original/HourlyHighlighter_GM_combined_11_3.pdf',
  njPrevailingIframe: 'https://lwdwebpt.dol.state.nj.us/prevailingWage/currentRates.htm',
  nflContracts:
    'https://github.com/nflverse/nflverse-data/releases/download/contracts/historical_contracts.parquet',
  nbaContracts: 'https://www.basketball-reference.com/contracts/players.html',
}

const EXEC_MIN = 100_000
const EXEC_MAX = 500_000_000
const SPORTS_MIN = 50_000
const SPORTS_MAX = 150_000_000

function parseMoneyToken(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : null
}

function edgarFilingIndexUrl(cik, accn) {
  const cikNum = String(cik).replace(/\D/g, '')
  const accnClean = String(accn).replace(/-/g, '')
  return `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accnClean}/`
}

function isGarbageUnionTitle(title) {
  const t = String(title).trim()
  if (!t || t.length > 120) return true
  if (/^\d+$/.test(t)) return true
  if (/^page\s+\d+/i.test(t)) return true
  if (/table of contents/i.test(t)) return true
  if (/\bcontinued\b/i.test(t) && t.length < 40) return true
  return false
}

async function secFetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': SEC_ECD_UA, Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`SEC HTTP ${res.status} for ${url}`)
  return res.json()
}

async function buildSecExecPay() {
  const frame = await secFetchJson(SOURCES.secEcd)
  const byCik = new Map()

  for (const row of frame.data ?? []) {
    const val = Number(row.val)
    if (!Number.isFinite(val) || val <= EXEC_MIN || val > EXEC_MAX) continue
    const cik = Number(row.cik)
    if (!cik) continue
    const prev = byCik.get(cik)
    if (!prev || val > prev.totalComp) {
      byCik.set(cik, {
        cik,
        companyName: String(row.entityName ?? '').trim(),
        totalComp: Math.round(val),
        fiscalYearEnd: row.end ?? row.start ?? null,
        accession: row.accn ?? null,
      })
    }
  }

  const secRatios = JSON.parse(
    await readFile(path.join(OUT_DIR, 'sec-pay-ratios.json'), 'utf8').catch(() => '{"ratios":{}}'),
  )

  const supplements = []

  const appleRatio = secRatios.ratios?.['apple-inc']
  if (appleRatio?.ceoPay && appleRatio.ceoPay >= EXEC_MIN && appleRatio.ceoPay <= EXEC_MAX) {
    supplements.push({
      cik: 320193,
      companyName: appleRatio.companyName || 'Apple Inc.',
      totalComp: Math.round(appleRatio.ceoPay),
      fiscalYearEnd: `${appleRatio.filingYear - 1}-09-27`,
      fiscalYearLabel: 'FY2025',
      role: 'Chief Executive Officer (PEO)',
      edgarUrl: appleRatio.filingUrl,
      source: appleRatio.source ?? 'SEC EDGAR DEF 14A proxy statement',
      supplementReason: 'missing_from_cy2025_ecd_frame',
    })
  }

  try {
    const conedUrl =
      'https://www.sec.gov/Archives/edgar/data/1047862/000104786226000078/ed-20260408.htm'
    const html = await fetchText(conedUrl, SEC_ECD_UA)
    const m = html.match(
      /startDate>2025-01-01[\s\S]{0,4000}?PeoTotalCompAmt"[^>]*>([0-9,]+)/i,
    )
    let peo2025 = m?.[1] ? parseMoneyToken(m[1]) : null
    if (!peo2025) {
      const allPeo = [...html.matchAll(/PeoTotalCompAmt"[^>]*>([0-9,]+)/g)].map((x) =>
        parseMoneyToken(x[1]),
      )
      peo2025 =
        allPeo.find((n) => n && n > 10_000_000 && n < EXEC_MAX) ??
        allPeo.filter(Boolean).sort((a, b) => b - a)[0]
    }
    if (peo2025) supplements.push(conEdRow(peo2025, conedUrl))
  } catch (err) {
    console.warn('Con Edison DEF 14A supplement skipped:', err.message)
  }

  function conEdRow(totalComp, edgarUrl) {
    return {
      cik: 1047862,
      companyName: 'Consolidated Edison, Inc.',
      totalComp: Math.round(totalComp),
      fiscalYearEnd: '2025-12-31',
      fiscalYearLabel: 'FY2025',
      role: 'Principal Executive Officer (PEO)',
      edgarUrl,
      source: 'SEC EDGAR DEF 14A (inline XBRL PeoTotalCompAmt)',
      supplementReason: 'missing_from_cy2025_ecd_frame',
    }
  }

  const rows = []
  for (const base of byCik.values()) {
    if (!base.companyName) continue
    const fyLabel =
      base.fiscalYearEnd && String(base.fiscalYearEnd).startsWith('2025')
        ? 'FY2025'
        : base.fiscalYearEnd && String(base.fiscalYearEnd).startsWith('2026')
          ? 'FY2026'
          : 'CY2025'
    rows.push({
      id: `sec-exec:${base.cik}`,
      cik: base.cik,
      companyName: base.companyName,
      role: 'Principal Executive Officer (PEO)',
      fiscalYearEnd: base.fiscalYearEnd,
      fiscalYearLabel: fyLabel,
      totalComp: base.totalComp,
      edgarUrl: base.accession
        ? edgarFilingIndexUrl(base.cik, base.accession)
        : `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${base.cik}&type=DEF+14A`,
      accession: base.accession,
      source: SOURCES.secEcd,
    })
  }

  for (const sup of supplements) {
    const existingIdx = rows.findIndex((r) => r.cik === sup.cik)
    const row = {
      id: `sec-exec:${sup.cik}`,
      cik: sup.cik,
      companyName: sup.companyName,
      role: sup.role,
      fiscalYearEnd: sup.fiscalYearEnd,
      fiscalYearLabel: sup.fiscalYearLabel,
      totalComp: sup.totalComp,
      edgarUrl: sup.edgarUrl,
      accession: null,
      source: sup.source,
      supplementReason: sup.supplementReason,
    }
    if (existingIdx >= 0) rows[existingIdx] = row
    else rows.push(row)
  }

  rows.sort((a, b) => b.totalComp - a.totalComp)

  const out = {
    generatedAt: new Date().toISOString(),
    sourceUrl: SOURCES.secEcd,
    userAgent: SEC_ECD_UA,
    stats: {rows: rows.length},
    rows,
  }
  await writeFile(path.join(OUT_DIR, 'sec-exec-pay.json'), JSON.stringify(out))
  console.log('sec-exec-pay.json rows:', rows.length)
  return out
}

async function parseFdnyScales() {
  const html = await fetchText(SOURCES.fdnyFirefighter, FETCH_UA)
  const rows = []
  const tableRe =
    /<td[^>]*data-label="Number of Years"[^>]*>([^<]+)<\/td>\s*<td[^>]*data-label="Total Possible Salary"[^>]*>\$([0-9,]+)/gi
  let m
  while ((m = tableRe.exec(html))) {
    const step = m[1].replace(/\s+/g, ' ').trim()
    const annual = parseMoneyToken(m[2])
    if (!annual) continue
    rows.push({
      id: `union-scale:fdny-firefighter-${slugify(step)}`,
      union: 'FDNY · UFA',
      title: `Firefighter · ${step}`,
      stepLabel: step,
      hourlyBase: null,
      hourlyBenefits: null,
      hourlyTotal: null,
      annualPay: annual,
      totalPackageAnnual: annual,
      notes: 'Base salary per official FDNY firefighter career page (excludes overtime & fringe).',
      sourceUrl: SOURCES.fdnyFirefighter,
      sourceLabel: 'FDNY careers (joinfdny.com)',
    })
  }
  const promoRe =
    /<td[^>]*data-label="Title"[^>]*>([^<]+)<\/td>\s*<td[^>]*data-label="Salary"[^>]*>\$([0-9,]+)/gi
  while ((m = promoRe.exec(html))) {
    const title = m[1].replace(/\s+/g, ' ').trim()
    const annual = parseMoneyToken(m[2])
    if (!annual || isGarbageUnionTitle(title)) continue
    rows.push({
      id: `union-scale:fdny-${slugify(title)}`,
      union: 'FDNY · UFA',
      title: `Firefighter promotion · ${title}`,
      stepLabel: 'Maximum',
      hourlyBase: null,
      hourlyBenefits: null,
      hourlyTotal: null,
      annualPay: annual,
      totalPackageAnnual: annual,
      notes: 'Promotional maximum salary (FDNY official schedule).',
      sourceUrl: SOURCES.fdnyFirefighter,
      sourceLabel: 'FDNY careers (joinfdny.com)',
    })
  }
  return rows
}

async function parseUpsScales() {
  const pdfPath = path.join(CACHE_DIR, 'ups-teamsters-progression.pdf')
  await downloadFile(SOURCES.upsProgression, pdfPath)
  const buf = await readFile(pdfPath)
  const text = (await pdf(buf)).text.replace(/\s+/g, ' ')
  const rows = []

  const progressionBlocks = [
    {
      id: 'ups-ft-package-car',
      union: 'UPS · Teamsters (National Master)',
      title: 'Full-time package car / feeder driver progression',
      re: /Full-time wage progression \(Article 41\.2\)[\s\S]*?Start Rate[\s\S]*?(\$[0-9.]+)[\s\S]*?\+12 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+24 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+36 months[\s\S]*?(\$[0-9.]+)/i,
      steps: ['Start', '12 months', '24 months', '36 months'],
    },
    {
      id: 'ups-ft-inside',
      union: 'UPS · Teamsters (National Master)',
      title: 'Full-time inside progression',
      re: /Full-time inside wage progression \(Article 41\.3\)[\s\S]*?Start Rate[\s\S]*?(\$[0-9.]+)[\s\S]*?\+12 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+24 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+36 months[\s\S]*?(\$[0-9.]+)/i,
      steps: ['Start', '12 months', '24 months', '36 months'],
    },
    {
      id: 'ups-pt',
      union: 'UPS · Teamsters (National Master)',
      title: 'Part-time progression',
      re: /Part-time air operations progression[\s\S]*?Start Rate[\s\S]*?(\$[0-9.]+)[\s\S]*?\+12 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+24 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+36 months[\s\S]*?(\$[0-9.]+)/i,
      steps: ['Start', '12 months', '24 months', '36 months'],
    },
  ]

  for (const block of progressionBlocks) {
    const match = text.match(block.re)
    if (!match) continue
    for (let i = 0; i < block.steps.length; i++) {
      const hourly = parseMoneyToken(match[i + 1])
      if (!hourly) continue
      rows.push({
        id: `union-scale:${block.id}-${slugify(block.steps[i])}`,
        union: block.union,
        title: `${block.title} · ${block.steps[i]}`,
        stepLabel: block.steps[i],
        hourlyBase: hourly,
        hourlyBenefits: null,
        hourlyTotal: hourly,
        annualPay: Math.round(hourly * 2080),
        totalPackageAnnual: Math.round(hourly * 2080),
        notes: 'Hourly base from UPS–Teamsters 2023–2028 progression tables (benefits per CBA, not parsed here).',
        sourceUrl: SOURCES.upsProgression,
        sourceLabel: 'UPS–Teamsters tentative agreement progression PDF',
      })
    }
  }

  const idx41 = text.indexOf('Full-time wage progression (Article 41.2)')
  if (idx41 > 0) {
    const chunk = text.slice(Math.max(0, idx41 - 200), idx41)
    const quadRe = /\$([0-9]+\.[0-9]{2})\$([0-9]+\.[0-9]{2})\$([0-9]+\.[0-9]{2})\$([0-9]+\.[0-9]{2})/g
    const quads = [...chunk.matchAll(quadRe)]
    const upsUnion = 'UPS · Teamsters (National Master)'
    const pushUpsHourly = (idSuffix, title, stepLabel, hourly, notes) => {
      if (!hourly) return
      rows.push({
        id: `union-scale:${idSuffix}`,
        union: upsUnion,
        title,
        stepLabel,
        hourlyBase: hourly,
        hourlyBenefits: null,
        hourlyTotal: hourly,
        annualPay: Math.round(hourly * 2080),
        totalPackageAnnual: Math.round(hourly * 2080),
        notes,
        sourceUrl: SOURCES.upsProgression,
        sourceLabel: 'UPS–Teamsters tentative agreement progression PDF',
      })
    }
    if (quads.length >= 2) {
      const mo36 = quads[quads.length - 3]
      const start = quads[quads.length - 2]
      const mo12 = quads[quads.length - 1]
      if (mo36 && start && mo12) {
        pushUpsHourly(
          'ups-ft-package-start',
          'Full-time package car / feeder · start rate (new progression)',
          'Start',
          parseMoneyToken(start[2]),
          'New-progression start (Article 41.2); "new" full-time package car column from PDF table.',
        )
        pushUpsHourly(
          'ups-ft-package-12mo',
          'Full-time package car / feeder · +12 months (new progression)',
          '+12 months',
          parseMoneyToken(mo12[2]),
          'New-progression +12 months rate from Article 41.2 package car table (PDF).',
        )
        pushUpsHourly(
          'ups-ft-package-36mo',
          'Full-time package car / feeder · +36 months (new progression)',
          '+36 months',
          parseMoneyToken(mo36[2]),
          'New-progression +36 months rate from Article 41.2 package car table (not contract max/top).',
        )
        pushUpsHourly(
          'ups-pt-air-start',
          'Part-time air · start rate (new progression)',
          'Start',
          parseMoneyToken(start[4]),
          'New-progression part-time start from progression tables in same PDF (Article 40.6).',
        )
      }
    }
  }

  return rows
}

async function parseUawGmScales() {
  const pdfPath = path.join(CACHE_DIR, 'uaw-gm-hourly-highlighter.pdf')
  await downloadFile(SOURCES.uawGmHourlyHighlighter, pdfPath)
  const buf = await readFile(pdfPath)
  const text = (await pdf(buf)).text.replace(/\s+/g, ' ')
  const rows = []

  const wageIncreaseRe =
    /(\d{1,2})%\s+(?:general\s+)?wage\s+increase|Wage\s+increases?\s+of\s+(\d+)%/gi
  const increases = []
  let wm
  while ((wm = wageIncreaseRe.exec(text))) {
    const pct = Number(wm[1] ?? wm[2])
    if (pct >= 3 && pct <= 30) increases.push(pct)
  }

  const uawUnion = 'UAW · General Motors'
  const pushUawHourly = (idSuffix, title, stepLabel, hourly, notes) => {
    if (!hourly) return
    rows.push({
      id: `union-scale:${idSuffix}`,
      union: uawUnion,
      title,
      stepLabel,
      hourlyBase: hourly,
      hourlyBenefits: null,
      hourlyTotal: hourly,
      annualPay: Math.round(hourly * 2080),
      totalPackageAnnual: Math.round(hourly * 2080),
      notes,
      sourceUrl: SOURCES.uawGmHourlyHighlighter,
      sourceLabel: 'UAW–GM hourly contract highlighter PDF',
    })
  }

  const currentTop = text.match(/Current Top Rate\$?([0-9.]+)\$?([0-9.]+)/)
  if (currentTop) {
    pushUawHourly(
      'uaw-gm-production-top-ratification',
      'GM production · current top rate at ratification',
      'Current top (production)',
      parseMoneyToken(currentTop[1]),
      '“Current Top Rate” row in UAW–GM highlighter “Top Rate Example” table (pre–11% GWI).',
    )
    pushUawHourly(
      'uaw-gm-skilled-top-ratification',
      'GM skilled trades · current top rate at ratification',
      'Current top (skilled)',
      parseMoneyToken(currentTop[2]),
      '“Current Top Rate” skilled-trades column at ratification in the same highlighter table.',
    )
  }

  const endTop = text.match(/End of Contract Top Rate\$?([0-9.]+)\$?([0-9.]+)/)
  if (endTop) {
    pushUawHourly(
      'uaw-gm-production-top-end-of-contract',
      'GM production · end-of-contract top rate (Sep 2028)',
      'End of contract top (production)',
      parseMoneyToken(endTop[1]),
      '“End of Contract Top Rate” for production in highlighter table (includes scheduled GWIs/COLA examples).',
    )
    pushUawHourly(
      'uaw-gm-skilled-top-end-of-contract',
      'GM skilled trades · end-of-contract top rate (Sep 2028)',
      'End of contract top (skilled)',
      parseMoneyToken(endTop[2]),
      '“End of Contract Top Rate” skilled-trades column at end of 2023 agreement term in highlighter.',
    )
  }

  const progressionRe =
    /Start\s+\$?([0-9.]+)\s+Twelve \(12\) months\s+\$?([0-9.]+)\s+Twenty-four \(24\) months\s+\$?([0-9.]+)\s+Thirty-six \(36\) months\s+\$?([0-9.]+)/i
  const prog = text.match(progressionRe)
  if (prog) {
    const labels = ['Start', '12 months', '24 months', '36 months']
    for (let i = 0; i < labels.length; i++) {
      const hourly = parseMoneyToken(prog[i + 1])
      if (!hourly) continue
      rows.push({
        id: `union-scale:uaw-gm-progression-${slugify(labels[i])}`,
        union: 'UAW · General Motors',
        title: `GM hourly progression · ${labels[i]}`,
        stepLabel: labels[i],
        hourlyBase: hourly,
        hourlyBenefits: null,
        hourlyTotal: hourly,
        annualPay: Math.round(hourly * 2080),
        totalPackageAnnual: Math.round(hourly * 2080),
        notes: 'Progression from 2023 UAW–GM national agreement (COLA projected per CBA when applicable).',
        sourceUrl: SOURCES.uawGmHourlyHighlighter,
        sourceLabel: 'UAW–GM hourly contract highlighter PDF',
      })
    }
  }

  return rows
}

async function buildUnionScales() {
  const parts = []
  for (const fn of [parseFdnyScales, parseUpsScales, parseUawGmScales]) {
    try {
      const chunk = await fn()
      parts.push(...chunk)
    } catch (err) {
      console.warn(`${fn.name} skipped:`, err.message)
    }
  }

  const rows = []
  const out = {
    generatedAt: new Date().toISOString(),
    sources: {
      fdny: SOURCES.fdnyFirefighter,
      ups: SOURCES.upsProgression,
      uawGm: SOURCES.uawGmHourlyHighlighter,
      integratedSchedules: 'pay-schedules.json',
    },
    stats: {rows: rows.length, legacyFlatRowsDeprecated: parts.length},
    rows,
  }
  await writeFile(path.join(OUT_DIR, 'union-scales.json'), JSON.stringify(out))
  console.log('union-scales.json rows:', rows.length)
  return out
}

async function buildNjPrevailing() {
  let html = ''
  try {
    html = await fetchText(SOURCES.njPrevailingIframe, FETCH_UA)
  } catch {
    try {
      const res = await fetch(SOURCES.njPrevailingIframe, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; tomvanz-pay-explorer/1.0; contact@tomvanz.com)',
          Referer:
            'https://www.nj.gov/labor/wageandhour/prevailing-rates/public-works/currentprevailingwage.shtml',
        },
      })
      if (res.ok) html = await res.text()
    } catch {
      /* unreachable */
    }
  }

  const rows = []
  if (html && !/incapsula|access denied/i.test(html)) {
    const rowRe =
      /<tr[^>]*>[\s\S]*?<td[^>]*>([^<]{3,80})<\/td>\s*<td[^>]*>\$?([0-9.]+)<\/td>\s*<td[^>]*>\$?([0-9.]+)<\/td>/gi
    let m
    while ((m = rowRe.exec(html))) {
      const trade = m[1].replace(/\s+/g, ' ').trim()
      const base = parseMoneyToken(m[2])
      const total = parseMoneyToken(m[3])
      if (!trade || !base || !total || isGarbageUnionTitle(trade)) continue
      if (base < 10 || base > 500) continue
      const id = `nj-prevailing:${slugify(trade)}`
      rows.push({
        id,
        trade,
        hourlyBase: base,
        hourlySupplement: Math.max(0, Math.round((total - base) * 100) / 100),
        hourlyTotal: total,
        annualFte2080: Math.round(total * 2080),
        effectiveLabel: 'Current NJ public works prevailing wage',
        scheduleLabel: 'NJ DOL prevailing wage · public works',
        scheduleTag: 'nj',
        sourceUrl:
          'https://www.nj.gov/labor/wageandhour/prevailing-rates/public-works/currentprevailingwage.shtml',
      })
    }
  }

  const out = {
    generatedAt: new Date().toISOString(),
    sourceUrl:
      'https://www.nj.gov/labor/wageandhour/prevailing-rates/public-works/currentprevailingwage.shtml',
    iframeUrl: SOURCES.njPrevailingIframe,
    stats: {rows: rows.length, parseable: rows.length > 0},
    rows,
  }
  await writeFile(path.join(OUT_DIR, 'nj-prevailing-wage.json'), JSON.stringify(out))
  console.log('nj-prevailing-wage.json rows:', rows.length, rows.length ? '' : '(skipped — source blocked)')
  return out
}

function nflMillion(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) return null
  return Math.round(v * 1_000_000)
}

async function buildNflContracts() {
  const parquetPath = path.join(CACHE_DIR, 'nfl-contracts.parquet')
  await downloadFile(SOURCES.nflContracts, parquetPath)
  const file = await asyncBufferFromFile(parquetPath)
  const raw = await parquetReadObjects({file})
  const rows = []
  const seen = new Set()

  for (const r of raw) {
    if (r.is_active !== true) continue
    const annual = nflMillion(r.apy)
    if (!annual || annual < SPORTS_MIN || annual > SPORTS_MAX) continue
    const player = String(r.player ?? '').trim()
    const team = String(r.team ?? '').trim()
    if (!player || !team) continue
    const gsis = r.gsis_id ? String(r.gsis_id) : ''
    const otc = r.otc_id != null ? String(r.otc_id) : ''
    const id = `sports:nfl:${gsis || otc || slugify(`${player}-${team}`)}`
    if (seen.has(id)) continue
    seen.add(id)
    rows.push({
      id,
      league: 'NFL',
      playerName: player,
      team,
      position: r.position ? String(r.position) : undefined,
      annualSalary: annual,
      totalValue: nflMillion(r.value),
      guaranteed: nflMillion(r.guaranteed),
      yearSigned: r.year_signed != null ? Number(r.year_signed) : null,
      contractYears: r.years != null ? Number(r.years) : null,
      sourceUrl: SOURCES.nflContracts,
      sourceLabel: 'nflverse historical contracts (active contracts)',
      detailUrl: r.player_page ? String(r.player_page) : undefined,
    })
  }
  rows.sort((a, b) => b.annualSalary - a.annualSalary)
  return rows
}

async function buildNbaContracts() {
  const html = await fetchText(SOURCES.nbaContracts, FETCH_UA)
  const rows = []
  const seen = new Set()
  const chunks = html.split('<tr ')
  for (const chunk of chunks) {
    if (!chunk.includes('data-stat="player"')) continue
    const playerMatch = chunk.match(/data-stat="player"[^>]*>[\s\S]*?>([^<]+)<\/a>/i)
    const teamMatch = chunk.match(/data-stat="team_id"[^>]*>[\s\S]*?>([A-Z]{2,4})<\/a>/i)
    const slugMatch = chunk.match(/data-append-csv="([^"]+)"/i)
    const y1Match = chunk.match(/data-stat="y1"[^>]*csk="(\d+)"/i)
    const gtdMatch = chunk.match(/data-stat="remain_gtd"[^>]*csk="(\d+)"/i)
    if (!playerMatch || !teamMatch || !y1Match) continue
    const playerName = playerMatch[1].trim()
    const team = teamMatch[1].trim()
    const annualSalary = Number(y1Match[1])
    if (!playerName || annualSalary < SPORTS_MIN || annualSalary > SPORTS_MAX) continue
    const slug = slugMatch?.[1] ?? slugify(playerName)
    const id = `sports:nba:${slug}:${team.toLowerCase()}`
    if (seen.has(id)) continue
    seen.add(id)
    rows.push({
      id,
      league: 'NBA',
      playerName,
      team,
      annualSalary,
      totalValue: gtdMatch ? Number(gtdMatch[1]) : null,
      guaranteed: gtdMatch ? Number(gtdMatch[1]) : null,
      yearSigned: null,
      contractYears: null,
      sourceUrl: SOURCES.nbaContracts,
      sourceLabel: 'Basketball-Reference player contracts',
      detailUrl: `https://www.basketball-reference.com/players/${slug[0]}/${slug}.html`,
    })
  }
  rows.sort((a, b) => b.annualSalary - a.annualSalary)
  return rows
}

async function buildSportsContracts() {
  const nfl = await buildNflContracts()
  const nba = await buildNbaContracts()
  const rows = [...nfl, ...nba]

  const out = {
    generatedAt: new Date().toISOString(),
    sources: {nfl: SOURCES.nflContracts, nba: SOURCES.nbaContracts},
    stats: {nfl: nfl.length, nba: nba.length, total: rows.length},
    slimPublicPath: '/john-pay/sports-search-slim.json',
    rows,
  }

  await mkdir(PUBLIC_DIR, {recursive: true})
  await writeFile(path.join(OUT_DIR, 'sports-contracts.json'), JSON.stringify(out))
  await writeFile(
    path.join(PUBLIC_DIR, 'sports-search-slim.json'),
    JSON.stringify({
      generatedAt: out.generatedAt,
      sources: out.sources,
      rows: out.rows,
    }),
  )
  console.log('sports-contracts.json rows:', rows.length, `(NFL ${nfl.length}, NBA ${nba.length})`)
  return out
}

async function main() {
  await ensureDirs()
  await mkdir(PUBLIC_DIR, {recursive: true})
  await buildSecExecPay()
  await buildUnionScales()
  await buildNjPrevailing()
  await buildSportsContracts()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})