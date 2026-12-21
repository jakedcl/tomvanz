/**
 * Shared parsers and helpers for integrated Money API pay schedules.
 */

import pdf from 'pdf-parse/lib/pdf-parse.js'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {
  CACHE_DIR,
  FETCH_UA,
  downloadFile,
  fetchText,
} from './john-pay-ingest-common.mjs'
import {GRADE_ORDER, extractGradeTables} from './john-pay-military-base-pay.mjs'

export const SCHEDULE_SOURCES = {
  fdny: 'https://www.joinfdny.com/careers/firefighter/',
  ups: 'https://teamster.org/wp-content/uploads/2023/07/2023-UPS-Tentative-Agreement_Progression-and-Mileage-Rates.pdf',
  uawGm:
    'https://actionnetwork.org/user_files/user_files/000/099/154/original/HourlyHighlighter_GM_combined_11_3.pdf',
  pef: 'https://oer.ny.gov/public-employees-federation-pef-salary-schedules',
  csea: 'https://oer.ny.gov/civil-service-employees-association-salary-schedules',
  troopers:
    'https://oer.ny.gov/police-benevolent-association-pba-troopers-salary-schedules',
  opmGsBase:
    'https://www.opm.gov/policy-data-oversight/pay-leave/salaries-wages/salary-tables/xml/2026/GS.xml',
  opmGsNy:
    'https://www.opm.gov/policy-data-oversight/pay-leave/salaries-wages/salary-tables/xml/2026/NY.xml',
  militaryPayChart: 'https://www.navycs.com/charts/2026-military-pay-chart.html',
  apwu: 'https://apwu.org/pay-scales/regular-employee-pay-scales/',
  nalcPay: 'https://assets.cms.nalc.org/news/research-and-economics/body/paychart-03-07-26.pdf',
  nypdNoe: 'https://www.nyc.gov/assets/dcas/downloads/pdf/noes/20266318000.pdf',
  dsnyNoe: 'https://www.nyc.gov/assets/dcas/downloads/pdf/noes/20222060000.pdf',
  uftTeachers:
    'https://www.uft.org/your-rights/salary/doe-and-city-salary-schedules/teacher-salary-schedule',
}

const UFT_EFFECTIVE_BLOCK = 'Sept. 14, 2025'
const UFT_FIXTURE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures/uft-teacher-salary-schedule.html',
)

export function parseMoneyToken(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : null
}

export function formatUsdRange(min, max) {
  const f = (n) =>
    n.toLocaleString('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0})
  return `${f(min)}–${f(max)}`
}

/** Pick first OER table whose caption or nearby text matches March 2026 (not 2030). */
export function pickMarch2026TableHtml(html, tableClass = 'table') {
  const re = new RegExp(
    `<table class="${tableClass}"[^>]*>([\\s\\S]*?)<\\/table>`,
    'gi',
  )
  const tables = [...html.matchAll(re)].map((m) => m[0])
  for (const block of tables) {
    const cap = /<caption>([^<]*)<\/caption>/i.exec(block)?.[1]?.replace(/&nbsp;/g, ' ') ?? ''
    const ctx = cap + block.slice(0, 200)
    if (/march\s+26,\s*2026/i.test(ctx) || /effective march 26, 2026/i.test(ctx)) {
      return {html: block, caption: cap.trim()}
    }
  }
  for (const block of tables) {
    const cap = /<caption>([^<]*)<\/caption>/i.exec(block)?.[1] ?? ''
    if (/2026/.test(cap) && !/2030/.test(cap)) return {html: block, caption: cap.trim()}
  }
  return null
}

function oerEffectiveDateLine(picked, fallback = 'March 26, 2026') {
  const cap = picked.caption.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  if (cap) return cap
  const fromTable = /effective\s+(march\s+\d{1,2},?\s+\d{4})/i.exec(picked.html)?.[1]
  if (fromTable) return fromTable.replace(/\s+/g, ' ').trim()
  return fallback
}

function parseOerGradeHiringJobTable(tableHtml) {
  const rows = []
  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
  let tr
  while ((tr = trRe.exec(tableHtml))) {
    const row = tr[1]
    const gradeMatch =
      /<td[^>]*>\s*(\d{1,2})\s*<\/td>/i.exec(row) ||
      /<p[^>]*>\s*(\d{1,2})\s*<\/p>/i.exec(row)
    if (!gradeMatch) continue
    const grade = Number(gradeMatch[1])
    if (grade < 1 || grade > 40) continue
    const money = [...row.matchAll(/\$?([0-9]{1,3}(?:,[0-9]{3})*)/g)]
      .map((m) => parseMoneyToken(m[1]))
      .filter((v) => v != null && v >= 20_000)
    if (money.length < 2) continue
    rows.push({grade, hiring: money[0], jobRate: money[1]})
  }
  return rows
}

function parseCseaMarch2026Table(tableHtml) {
  const tracks = []
  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
  let tr
  while ((tr = trRe.exec(tableHtml))) {
    const row = tr[1]
    if (!/<p[^>]*>\s*\d+\s*<\/p>/i.test(row)) continue
    const grade = Number(/<p[^>]*>\s*(\d+)\s*<\/p>/i.exec(row)?.[1])
    if (!grade || grade > 25) continue
    const nums = [...row.matchAll(/<p[^>]*>\s*([0-9,]+)\s*<\/p>/gi)]
      .map((m) => parseMoneyToken(m[1]))
      .filter((v) => v != null && v >= 20_000)
    if (nums.length < 7) continue
    const labels = [
      'Hiring rate',
      'Step 1',
      'Step 2',
      'Step 3',
      'Step 4',
      'Step 5',
      'Step 6',
      'Job rate',
    ]
    const steps = []
    for (let i = 0; i < labels.length && i < nums.length; i++) {
      const highlight =
        i === 0 ? 'start' : labels[i] === 'Job rate' ? 'top' : undefined
      steps.push({label: labels[i], annual: nums[i], highlight})
    }
    tracks.push({id: `grade-${grade}`, label: `Grade ${grade}`, steps})
  }
  return tracks
}

export async function buildFdnySchedule() {
  const html = await fetchText(SCHEDULE_SOURCES.fdny, FETCH_UA)
  const steps = []
  const ladderRe =
    /<td[^>]*data-label="Number of Years"[^>]*>([^<]+)<\/td>\s*<td[^>]*data-label="Total Possible Salary"[^>]*>\$([0-9,]+)/gi
  let m
  while ((m = ladderRe.exec(html))) {
    const label = m[1].replace(/\s+/g, ' ').trim()
    const annual = parseMoneyToken(m[2])
    if (!annual) continue
    const highlight = /starting/i.test(label)
      ? 'start'
      : /5\.5\s*year/i.test(label)
        ? 'top'
        : undefined
    steps.push({label, annual, highlight})
  }
  const promotions = []
  const promoRe =
    /<td[^>]*data-label="Rank"[^>]*>([^<]+)<\/td>\s*<td[^>]*data-label="Salary"[^>]*>\$([0-9,]+)/gi
  while ((m = promoRe.exec(html))) {
    const label = m[1].replace(/\s+/g, ' ').trim()
    const annual = parseMoneyToken(m[2])
    if (label && annual) promotions.push({label, annual, highlight: 'top'})
  }
  const payMin = steps[0]?.annual ?? 0
  const payMax = Math.max(
    steps.at(-1)?.annual ?? 0,
    ...promotions.map((p) => p.annual),
  )
  return {
    id: 'schedule-fdny-firefighter',
    listKind: 'union-scale',
    title: 'FDNY Firefighter',
    subtitle: 'FDNY · UFA',
    badge: 'Union scale',
    summaryLine: `${formatUsdRange(payMin, payMax)} · ${steps.length} steps`,
    payMin,
    payMax,
    sourceUrl: SCHEDULE_SOURCES.fdny,
    sourceLabel: 'FDNY careers (joinfdny.com)',
    notes:
      'Base salary per official FDNY firefighter career page (excludes overtime and fringe). Promotion maximums from the same page.',
    tracks: [{id: 'firefighter', label: 'Firefighter', steps}],
    promotions,
    searchText:
      'fdny firefighter ufa union starting salary lieutenant captain battalion chief',
    metroId: 'nyc',
  }
}

async function parseUpsPdfText() {
  const pdfPath = `${CACHE_DIR}/ups-teamsters-progression.pdf`
  await downloadFile(SCHEDULE_SOURCES.ups, pdfPath)
  const buf = await readFile(pdfPath)
  return (await pdf(buf)).text.replace(/\s+/g, ' ')
}

function upsProgressionFromRegex(text, articleLabel, re, stepLabels) {
  const match = text.match(re)
  if (!match) return null
  const steps = []
  for (let i = 0; i < stepLabels.length; i++) {
    const hourly = parseMoneyToken(match[i + 1])
    if (!hourly) continue
    const highlight =
      i === 0 ? 'start' : i === stepLabels.length - 1 ? 'top' : undefined
    steps.push({
      label: stepLabels[i],
      hourly,
      annual: Math.round(hourly * 2080),
      highlight,
    })
  }
  return steps.length ? {id: articleLabel.id, label: articleLabel.label, steps} : null
}

function upsStepsFromFourColQuads(quads, colIndex) {
  if (quads.length < 4) return null
  const last4 = quads.slice(-4)
  const hourlyAt = (rowIdx) => parseMoneyToken(last4[rowIdx][colIndex])
  const sequence = [
    {label: 'Start', row: 2, highlight: 'start'},
    {label: '+12 months', row: 3},
    {label: '+24 months', row: 0},
    {label: '+36 months', row: 1, highlight: 'top'},
  ]
  const steps = sequence
    .map(({label, row, highlight}) => {
      const hourly = hourlyAt(row)
      if (!hourly) return null
      return {label, hourly, annual: Math.round(hourly * 2080), highlight}
    })
    .filter(Boolean)
  return steps.length >= 3 ? steps : null
}

function upsTracksFromQuadFallback(text) {
  const idx41 = text.indexOf('Full-time wage progression (Article 41.2)')
  if (idx41 < 0) return []
  const chunk = text.slice(Math.max(0, idx41 - 280), idx41)
  const quadRe = /\$([0-9]+\.[0-9]{2})\$([0-9]+\.[0-9]{2})\$([0-9]+\.[0-9]{2})\$([0-9]+\.[0-9]{2})/g
  const quads = [...chunk.matchAll(quadRe)]
  const variants = []
  const pushVariant = (id, label, trackLabel, colIndex) => {
    const steps = upsStepsFromFourColQuads(quads, colIndex)
    if (!steps) return
    variants.push({
      id,
      label,
      tracks: [{id, label: trackLabel, steps}],
    })
  }
  // PDF lays out Old/New × Package/Inside or Air/PT columns; new progression is columns 2 and 4.
  pushVariant(
    'ft-package',
    'Full-time package car / feeder',
    'New progression (Article 41.2)',
    2,
  )
  pushVariant('ft-inside', 'Full-time inside', 'New progression (Article 41.3)', 4)
  pushVariant('ft-air', 'Full-time air', 'New progression (Article 40.6(b))', 2)
  pushVariant('pt-air', 'Part-time air', 'New progression (Article 40.6(a))', 4)
  return variants
}

export async function buildUpsSchedule() {
  const text = await parseUpsPdfText()
  const variants = []
  const blocks = [
    {
      id: 'ft-package',
      label: 'Full-time package car / feeder',
      re: /Full-time wage progression \(Article 41\.2\)[\s\S]*?Start Rate[\s\S]*?(\$[0-9.]+)[\s\S]*?\+12 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+24 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+36 months[\s\S]*?(\$[0-9.]+)/i,
      steps: ['Start', '+12 months', '+24 months', '+36 months'],
    },
    {
      id: 'ft-inside',
      label: 'Full-time inside',
      re: /Full-time inside wage progression \(Article 41\.3\)[\s\S]*?Start Rate[\s\S]*?(\$[0-9.]+)[\s\S]*?\+12 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+24 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+36 months[\s\S]*?(\$[0-9.]+)/i,
      steps: ['Start', '+12 months', '+24 months', '+36 months'],
    },
    {
      id: 'ft-air',
      label: 'Full-time air',
      re: /Full-time air operations progression[\s\S]*?Start Rate[\s\S]*?(\$[0-9.]+)[\s\S]*?\+12 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+24 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+36 months[\s\S]*?(\$[0-9.]+)/i,
      steps: ['Start', '+12 months', '+24 months', '+36 months'],
    },
    {
      id: 'pt-air',
      label: 'Part-time air',
      re: /Part-time air operations progression[\s\S]*?Start Rate[\s\S]*?(\$[0-9.]+)[\s\S]*?\+12 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+24 months[\s\S]*?(\$[0-9.]+)[\s\S]*?\+36 months[\s\S]*?(\$[0-9.]+)/i,
      steps: ['Start', '+12 months', '+24 months', '+36 months'],
    },
  ]
  for (const b of blocks) {
    const track = upsProgressionFromRegex(
      text,
      {id: b.id, label: b.label},
      b.re,
      b.steps,
    )
    if (track) variants.push({id: b.id, label: b.label, tracks: [track]})
  }
  if (!variants.length) {
    variants.push(...upsTracksFromQuadFallback(text))
  }
  if (!variants.length) throw new Error('UPS: no progression tables parsed')
  const allAnnual = variants.flatMap((v) =>
    v.tracks.flatMap((t) => t.steps.map((s) => s.annual ?? 0)),
  )
  const payMin = Math.min(...allAnnual.filter(Boolean))
  const payMax = Math.max(...allAnnual.filter(Boolean))
  return {
    id: 'schedule-ups-teamsters',
    listKind: 'union-scale',
    title: 'UPS · Teamsters wage progression',
    subtitle: 'UPS · Teamsters National Master Agreement',
    badge: 'Union scale',
    summaryLine: `${variants.length} tracks · hourly progressions`,
    payMin,
    payMax,
    sourceUrl: SCHEDULE_SOURCES.ups,
    sourceLabel: 'UPS–Teamsters tentative agreement progression PDF',
    notes:
      'Hourly base from UPS–Teamsters 2023–2028 progression tables (benefits per CBA, not parsed here). Annualized at 2,080 hours where shown.',
    tracks: variants[0].tracks,
    variants,
    searchText: 'ups teamsters package driver inside air progression feeder',
    metroId: null,
  }
}

export async function buildUawGmSchedule() {
  const pdfPath = `${CACHE_DIR}/uaw-gm-hourly-highlighter.pdf`
  await downloadFile(SCHEDULE_SOURCES.uawGm, pdfPath)
  const text = (await pdf(await readFile(pdfPath))).text.replace(/\s+/g, ' ')
  const variants = []
  const currentTop = text.match(/Current Top Rate\$?([0-9.]+)\$?([0-9.]+)/)
  const endTop = text.match(/End of Contract Top Rate\$?([0-9.]+)\$?([0-9.]+)/)
  if (currentTop) {
    variants.push({
      id: 'current-top',
      label: 'Current top rate at ratification',
      tracks: [
        {
          id: 'production',
          label: 'Production',
          steps: [
            {
              label: 'Current top',
              hourly: parseMoneyToken(currentTop[1]),
              annual: Math.round(parseMoneyToken(currentTop[1]) * 2080),
              highlight: 'top',
            },
          ],
        },
        {
          id: 'skilled',
          label: 'Skilled trades',
          steps: [
            {
              label: 'Current top',
              hourly: parseMoneyToken(currentTop[2]),
              annual: Math.round(parseMoneyToken(currentTop[2]) * 2080),
              highlight: 'top',
            },
          ],
        },
      ],
    })
  }
  if (endTop) {
    variants.push({
      id: 'end-of-contract',
      label: 'End of contract top (Sep 2028)',
      tracks: [
        {
          id: 'production',
          label: 'Production',
          steps: [
            {
              label: 'End of contract top',
              hourly: parseMoneyToken(endTop[1]),
              annual: Math.round(parseMoneyToken(endTop[1]) * 2080),
              highlight: 'top',
            },
          ],
        },
        {
          id: 'skilled',
          label: 'Skilled trades',
          steps: [
            {
              label: 'End of contract top',
              hourly: parseMoneyToken(endTop[2]),
              annual: Math.round(parseMoneyToken(endTop[2]) * 2080),
              highlight: 'top',
            },
          ],
        },
      ],
    })
  }
  const progRe =
    /Start\s+\$?([0-9.]+)\s+Twelve \(12\) months\s+\$?([0-9.]+)\s+Twenty-four \(24\) months\s+\$?([0-9.]+)\s+Thirty-six \(36\) months\s+\$?([0-9.]+)/i
  const prog = text.match(progRe)
  if (prog) {
    const labels = ['Start', '+12 months', '+24 months', '+36 months']
    const steps = labels.map((label, i) => {
      const hourly = parseMoneyToken(prog[i + 1])
      return {
        label,
        hourly,
        annual: Math.round(hourly * 2080),
        highlight: i === 0 ? 'start' : i === labels.length - 1 ? 'top' : undefined,
      }
    })
    variants.push({
      id: 'progression',
      label: 'National hourly progression',
      tracks: [{id: 'hourly', label: 'Hourly progression', steps}],
    })
  }
  const allAnnual = variants.flatMap((v) =>
    v.tracks.flatMap((t) => t.steps.map((s) => s.annual ?? (s.hourly ?? 0) * 2080)),
  )
  return {
    id: 'schedule-uaw-gm',
    listKind: 'union-scale',
    title: 'UAW · General Motors hourly',
    subtitle: 'UAW · General Motors',
    badge: 'Union scale',
    summaryLine: 'Production & skilled trades · start & top progressions',
    payMin: Math.min(...allAnnual.filter(Boolean)),
    payMax: Math.max(...allAnnual.filter(Boolean)),
    sourceUrl: SCHEDULE_SOURCES.uawGm,
    sourceLabel: 'UAW–GM hourly contract highlighter PDF',
    tracks: variants[0]?.tracks ?? [],
    variants,
    searchText: 'uaw gm general motors production skilled trades hourly',
    metroId: null,
  }
}

export async function buildPefSchedule() {
  const html = await fetchText(SCHEDULE_SOURCES.pef, FETCH_UA)
  const picked = pickMarch2026TableHtml(html)
  if (!picked) throw new Error('PEF: March 2026 table not found')
  const gradeRows = parseOerGradeHiringJobTable(picked.html)
  if (gradeRows.length < 30) {
    throw new Error(`PEF: expected 30+ grades, got ${gradeRows.length}`)
  }
  const tracks = gradeRows.map(({grade, hiring, jobRate}) => ({
    id: `grade-${grade}`,
    label: `Grade ${grade}`,
    steps: [
      {label: 'Hiring rate', annual: hiring, highlight: 'start'},
      {label: 'Job rate', annual: jobRate, highlight: 'top'},
    ],
  }))
  const payMin = Math.min(...gradeRows.map((r) => r.hiring))
  const payMax = Math.max(...gradeRows.map((r) => r.jobRate))
  return {
    id: 'schedule-ny-state-pef',
    listKind: 'ny-state-schedule',
    title: 'NY State PEF (PS&T)',
    subtitle: 'Public Employees Federation · March 2026 schedule',
    badge: 'NY State',
    summaryLine: `Grades 1–${gradeRows.length} · hiring & job rate`,
    payMin,
    payMax,
    sourceUrl: SCHEDULE_SOURCES.pef,
    sourceLabel: 'NYS Office of Employee Relations · PEF schedules',
    notes: `Effective ${oerEffectiveDateLine(picked)}. Published OER table lists hiring rate and job rate per grade.`,
    tracks,
    searchText: 'ny state pef public employees federation salary grade ps&t',
    metroId: 'nyc',
  }
}

export async function buildCseaSchedule() {
  const html = await fetchText(SCHEDULE_SOURCES.csea, FETCH_UA)
  const picked = pickMarch2026TableHtml(html)
  if (!picked) throw new Error('CSEA: March 2026 table not found')
  const tracks = parseCseaMarch2026Table(picked.html)
  if (tracks.length < 20) throw new Error(`CSEA: expected 20+ grades, got ${tracks.length}`)
  const annuals = tracks.flatMap((t) => t.steps.map((s) => s.annual ?? 0))
  return {
    id: 'schedule-ny-state-csea',
    listKind: 'ny-state-schedule',
    title: 'NY State CSEA',
    subtitle: 'CSEA / AFSCME Local 1000 · March 2026 schedule',
    badge: 'NY State',
    summaryLine: `Grades 1–${tracks.length} · Steps 1–6 + job rate`,
    payMin: Math.min(...annuals),
    payMax: Math.max(...annuals),
    sourceUrl: SCHEDULE_SOURCES.csea,
    sourceLabel: 'NYS Office of Employee Relations · CSEA schedules',
    tracks,
    searchText: 'ny state csea afscme salary grade steps job rate',
    metroId: 'nyc',
  }
}

export async function buildTrooperSchedule() {
  const html = await fetchText(SCHEDULE_SOURCES.troopers, FETCH_UA)
  const tables = [...html.matchAll(/<table class="table">([\s\S]*?)<\/table>/gi)]
  let best = null
  for (const m of tables) {
    const body = m[1]
    const cap = /<caption>([^<]*)<\/caption>/i.exec(body)?.[1] ?? ''
    if (!/4\/1\/2025/i.test(cap)) continue
    if (!/trainee\s*1/i.test(body) && !/step\s*1/i.test(body)) continue
    best = body
    break
  }
  if (!best) throw new Error('Trooper: 4/1/2025 schedule table not found')
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
  const steps = []
  let rowMatch
  while ((rowMatch = rowRe.exec(best))) {
    const row = rowMatch[1]
    const title = /<th[^>]*>([^<]+)<\/th>/i.exec(row)?.[1]?.trim()
    if (!title) continue
    const val = parseMoneyToken(
      [...row.matchAll(/\$([0-9,]+)/g)].map((x) => x[1]).pop(),
    )
    if (!val) continue
    const label = title.replace(/\s+/g, ' ')
    const highlight = /trainee/i.test(label)
      ? 'start'
      : /step\s*5/i.test(label)
        ? 'top'
        : undefined
    steps.push({label, annual: val, highlight})
  }
  return {
    id: 'schedule-ny-state-trooper',
    listKind: 'ny-state-schedule',
    title: 'NY State Police Trooper',
    subtitle: 'PBA Troopers · effective 4/1/2025',
    badge: 'NY State',
    summaryLine: `${formatUsdRange(steps[0].annual, steps.at(-1).annual)} · ${steps.length} published steps`,
    payMin: steps[0].annual,
    payMax: steps.at(-1).annual,
    sourceUrl: SCHEDULE_SOURCES.troopers,
    sourceLabel: 'NYS OER · State Police Trooper schedules',
    notes: 'All Others (statewide baseline) column from official trooper schedule.',
    tracks: [{id: 'trooper', label: 'State Police Trooper (statewide)', steps}],
    searchText: 'ny state trooper pba state police salary trainee',
    metroId: 'nyc',
  }
}

function parseOpmGsXml(xml) {
  const tracks = []
  const gradeRe = /<Grade>([\s\S]*?)<\/Grade>/gi
  let gm
  let gradeNum = 0
  while ((gm = gradeRe.exec(xml))) {
    gradeNum++
    const block = gm[1]
    if (gradeNum < 1 || gradeNum > 15) continue
    const steps = []
    const stepRe = /<Step>([\s\S]*?)<\/Step>/gi
    let sm
    while ((sm = stepRe.exec(block))) {
      const sb = sm[1]
      const stepNum = Number(/<Value>(\d+)<\/Value>/i.exec(sb)?.[1])
      const annual = Number(/<Annual>(\d+)<\/Annual>/i.exec(sb)?.[1])
      const hourly = Number(/<Hourly>([0-9.]+)<\/Hourly>/i.exec(sb)?.[1])
      if (!stepNum || !annual) continue
      steps.push({
        label: `Step ${stepNum}`,
        annual,
        hourly,
        highlight: stepNum === 1 ? 'start' : stepNum === 10 ? 'top' : undefined,
      })
    }
    if (steps.length < 5) continue
    tracks.push({id: `gs-${gradeNum}`, label: `GS-${gradeNum}`, steps})
  }
  return tracks
}

export async function buildGsSchedule() {
  const [baseXml, nyXml] = await Promise.all([
    fetchText(SCHEDULE_SOURCES.opmGsBase, FETCH_UA),
    fetchText(SCHEDULE_SOURCES.opmGsNy, FETCH_UA),
  ])
  const baseTracks = parseOpmGsXml(baseXml)
  const nyTracks = parseOpmGsXml(nyXml)
  if (baseTracks.length < 15) throw new Error(`GS base: ${baseTracks.length} grades`)
  const annuals = baseTracks.flatMap((t) => t.steps.map((s) => s.annual))
  return {
    id: 'schedule-federal-gs-2026',
    listKind: 'federal-gs-schedule',
    title: 'Federal General Schedule (GS)',
    subtitle: 'OPM 2026 · 1% increase · effective January 2026',
    badge: 'Federal GS',
    summaryLine: 'GS-1 to GS-15 · 10 steps',
    payMin: Math.min(...annuals),
    payMax: Math.max(...annuals),
    sourceUrl: SCHEDULE_SOURCES.opmGsBase,
    sourceLabel: 'U.S. Office of Personnel Management · 2026 GS tables',
    tracks: baseTracks,
    variants: [
      {id: 'base', label: 'Base (GS national)', tracks: baseTracks},
      {id: 'ny', label: 'NYC-Newark, NY-NJ-CT-PA', tracks: nyTracks},
    ],
    searchText:
      'federal gs general schedule opm grade step gs-7 gs-9 gs-11 gs-12 gs-13 nyc locality',
    metroId: null,
  }
}

/** E-1 (and similar) charts repeat "<2" for the &lt;4 months rate — move it first as "&lt;4 mo". */
function normalizeMilitaryPaySteps(steps) {
  const strayIdx = steps.findIndex(
    (s, i) =>
      i > 0 &&
      s.label === '<2' &&
      s.monthly != null &&
      steps[0]?.monthly != null &&
      s.monthly < steps[0].monthly,
  )
  if (strayIdx < 0) return steps
  const early = {...steps[strayIdx], label: '<4 mo', highlight: 'start'}
  const tail = steps
    .filter((_, i) => i !== strayIdx)
    .map((s, i, arr) => ({
      ...s,
      highlight: i === arr.length - 1 ? 'top' : undefined,
    }))
  return [early, ...tail]
}

export async function buildMilitarySchedule() {
  const html = await fetchText(SCHEDULE_SOURCES.militaryPayChart, FETCH_UA)
  const series = extractGradeTables(html)
  const yosByGrade = series.yosLabelsByGrade ?? new Map()
  const tracks = []
  for (const grade of GRADE_ORDER) {
    const monthlies = series.get(grade) ?? []
    if (!monthlies.length) continue
    const gradeYos = yosByGrade.get(grade) ?? []
    let steps = monthlies.map((monthly, i) => ({
      label: gradeYos[i] ?? `YOS ${i}`,
      monthly,
      annual: Math.round(monthly * 12),
      highlight: i === 0 ? 'start' : i === monthlies.length - 1 ? 'top' : undefined,
    }))
    steps = normalizeMilitaryPaySteps(steps)
    const role = grade.startsWith('E-')
      ? `Enlisted ${grade}`
      : grade.startsWith('W-')
        ? `Warrant officer ${grade}`
        : `Officer ${grade}`
    tracks.push({
      id: grade.toLowerCase(),
      label: role,
      steps,
      yosLabels: steps.map((s) => s.label),
    })
  }
  const annuals = tracks.flatMap((t) => t.steps.map((s) => s.annual))
  return {
    id: 'schedule-military-base-pay-2026',
    listKind: 'federal-military-base-pay',
    title: 'U.S. Military base pay (2026)',
    subtitle: 'DFAS basic pay · monthly taxable',
    badge: 'Military base pay',
    summaryLine: 'E-1 to O-10 · full years-of-service columns',
    payMin: Math.min(...annuals),
    payMax: Math.max(...annuals),
    sourceUrl: SCHEDULE_SOURCES.militaryPayChart,
    sourceLabel: '2026 Military Base Pay (DFAS)',
    tracks,
    searchText: tracks.map((t) => t.label).join(' '),
    metroId: null,
  }
}

function parseApwuByGrade(html) {
  const tabStart = html.indexOf('pay-scale-tab full-time-annual-rates active')
  if (tabStart < 0) return {}
  const tableOpen = html.indexOf('<table class="pay-table">', tabStart)
  if (tableOpen < 0 || tableOpen > tabStart + 120_000) return {}
  const tableClose = html.indexOf('</table>', tableOpen)
  if (tableClose < 0) return {}
  const table = html.slice(tableOpen, tableClose + '</table>'.length)
  const grades = [...table.matchAll(/<th>Grade (\d+)<\/th>/gi)].map((m) => Number(m[1]))
  const rows = [...table.matchAll(/<tr><td class="col-label">([^<]+)<\/td>([\s\S]*?)<\/tr>/gi)]
  const byGrade = {}
  for (const grade of grades) byGrade[grade] = {}
  const skipSteps = new Set(['Step Increment', 'Red Circle'])
  for (const row of rows) {
    const step = row[1].trim()
    if (skipSteps.has(step)) continue
    const cells = [...row[2].matchAll(/\$([0-9,]+)/g)].map((m) => parseMoneyToken(m[1]))
    cells.forEach((val, idx) => {
      const g = grades[idx]
      if (!g || !val || val < 35_000) return
      byGrade[g][step] = val
    })
  }
  return byGrade
}

export async function buildApwuSchedule() {
  const html = await fetchText(SCHEDULE_SOURCES.apwu, FETCH_UA)
  const byGrade = parseApwuByGrade(html)
  const tracks = Object.keys(byGrade)
    .map(Number)
    .filter((g) => g >= 4 && g <= 11)
    .sort((a, b) => a - b)
    .map((grade) => {
      const stepsMap = byGrade[String(grade)]
      const ordered = Object.entries(stepsMap).sort((a, b) => a[1] - b[1])
      const steps = ordered.map(([label, annual], i) => ({
        label,
        annual,
        highlight:
          i === 0 ? 'start' : i === ordered.length - 1 ? 'top' : undefined,
      }))
      return {id: `grade-${grade}`, label: `APWU Grade ${grade}`, steps}
    })
  const annuals = tracks.flatMap((t) => t.steps.map((s) => s.annual))
  return {
    id: 'schedule-usps-apwu',
    listKind: 'federal-usps',
    title: 'USPS · APWU regular employee scales',
    subtitle: 'Grades 4–11 · effective Nov 14, 2026',
    badge: 'USPS',
    summaryLine: `Grades 4–11 · full step ladders`,
    payMin: Math.min(...annuals),
    payMax: Math.max(...annuals),
    sourceUrl: SCHEDULE_SOURCES.apwu,
    sourceLabel: 'APWU regular employee pay scales',
    tracks,
    searchText: 'usps apwu postal clerk maintenance grade steps',
    metroId: null,
  }
}

function parseNalcTable(text, tableNum) {
  const marker =
    tableNum === 1
      ? 'Table 1: City Carrier Schedule'
      : 'Table 2: City Carrier Schedule'
  const start = text.indexOf(marker)
  if (start < 0) return null
  const chunk = text.slice(start, start + 4000)
  const line =
    /City Carrier \(Grade 2\)\s+([\d,\s]+)/i.exec(chunk)?.[1] ?? ''
  const vals = [...line.matchAll(/(\d{2,3},\d{3}|\d{5,6})/g)]
    .map((m) => parseMoneyToken(m[1]))
    .filter((v) => v >= 35_000 && v <= 120_000)
  vals.sort((a, b) => a - b)
  if (vals.length < 5) return null
  return vals.map((annual, i) => ({
    label: `Step ${i + 1}`,
    annual,
    highlight: i === 0 ? 'start' : i === vals.length - 1 ? 'top' : undefined,
  }))
}

export async function buildNalcSchedule() {
  const dest = `${CACHE_DIR}/nalc-city-carrier-2026.pdf`
  await downloadFile(SCHEDULE_SOURCES.nalcPay, dest, FETCH_UA)
  const text = (await pdf(await readFile(dest))).text
  const t1 = parseNalcTable(text, 1)
  const t2 = parseNalcTable(text, 2)
  const variants = []
  if (t1) {
    variants.push({
      id: 'table-1',
      label: 'Table 1 · career before Jan 12, 2013',
      tracks: [{id: 'grade-2', label: 'City carrier (Grade 2)', steps: t1}],
    })
  }
  if (t2) {
    variants.push({
      id: 'table-2',
      label: 'Table 2 · career on/after Jan 12, 2013',
      tracks: [{id: 'grade-2', label: 'City carrier (Grade 2)', steps: t2}],
    })
  }
  if (!variants.length) throw new Error('NALC: tables not parsed')
  const annuals = variants.flatMap((v) =>
    v.tracks.flatMap((t) => t.steps.map((s) => s.annual)),
  )
  return {
    id: 'schedule-usps-nalc',
    listKind: 'federal-usps',
    title: 'USPS · NALC city carrier',
    subtitle: 'NALC city carrier pay chart · Mar 7, 2026',
    badge: 'USPS',
    summaryLine: 'Tables 1–2 · full step ladders',
    payMin: Math.min(...annuals),
    payMax: Math.max(...annuals),
    sourceUrl: SCHEDULE_SOURCES.nalcPay,
    sourceLabel: 'NALC city carrier pay chart PDF',
    tracks: variants[0].tracks,
    variants,
    searchText: 'usps nalc city letter carrier table steps',
    metroId: null,
  }
}

async function parseNoeSalaryPair(pdfUrl) {
  const dest = `${CACHE_DIR}/${pdfUrl.split('/').pop()}`
  await downloadFile(pdfUrl, dest, FETCH_UA)
  const text = (await pdf(await readFile(dest))).text.replace(/\s+/g, ' ')
  const minM = /minimum salary is \$([0-9,]+)/i.exec(text)
  const topM = /reaching \$([0-9,]+) per annum at the completion of five and one-half years/i.exec(
    text,
  )
  if (!minM || !topM) return null
  return {
    start: parseMoneyToken(minM[1]),
    top: parseMoneyToken(topM[1]),
  }
}

export async function buildNypdSchedule() {
  const pair = await parseNoeSalaryPair(SCHEDULE_SOURCES.nypdNoe)
  if (!pair) throw new Error('NYPD: salary lines not found in DCAS NOE')
  const steps = [
    {label: 'Starting salary', annual: pair.start, highlight: 'start'},
    {
      label: 'After 5½ years',
      annual: pair.top,
      highlight: 'top',
    },
  ]
  return {
    id: 'schedule-nyc-nypd-officer',
    listKind: 'ny-state-schedule',
    title: 'NYPD Police Officer',
    subtitle: 'NYC civil service · DCAS exam notice',
    badge: 'NYC civil service',
    summaryLine: `${formatUsdRange(pair.start, pair.top)} · published start & 5½-year top`,
    payMin: pair.start,
    payMax: pair.top,
    sourceUrl: SCHEDULE_SOURCES.nypdNoe,
    sourceLabel: 'NYC DCAS Notice of Examination (Police Officer)',
    notes:
      'Only the minimum starting salary and salary at 5½ years are published in the official DCAS exam notice; intermediate increments are not listed there.',
    tracks: [{id: 'po', label: 'Police Officer', steps}],
    searchText: 'nypd police officer nyc salary civil service',
    metroId: 'nyc',
  }
}

async function loadUftScheduleHtml() {
  const candidates = []
  try {
    candidates.push(await fetchText(SCHEDULE_SOURCES.uftTeachers, FETCH_UA))
  } catch {
    /* official host may block automated fetch; fall back below */
  }
  try {
    candidates.push(await readFile(`${CACHE_DIR}/uft-teacher-salary-schedule.html`, 'utf8'))
  } catch {
    /* optional cache */
  }
  candidates.push(await readFile(UFT_FIXTURE, 'utf8'))
  for (const html of candidates) {
    if (html.toLowerCase().includes(UFT_EFFECTIVE_BLOCK.toLowerCase())) return html
  }
  return candidates.at(-1) ?? ''
}

function decodeUftCellText(cellHtml) {
  return cellHtml
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(?:0*160|xa0);/gi, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function isUftBlankCell(text) {
  return !text || /^[\s\u00a0]*$/.test(text)
}

function parseUftLaneLabel(cellHtml) {
  return decodeUftCellText(cellHtml)
}

function parseUftTeacherTable2025(html) {
  const tableRe = /<table><tbody>([\s\S]*?)<\/tbody><\/table>/gi
  let block = null
  let m
  while ((m = tableRe.exec(html))) {
    const inner = m[1]
    if (
      /<td[^>]*colspan="9"[^>]*>\s*Sept\.\s*14,\s*2025\s*<\/td>/i.test(inner) &&
      /<td[^>]*>\s*1A\s*<\/td>/i.test(inner)
    ) {
      block = `<table><tbody>${inner}</tbody></table>`
      break
    }
  }
  if (!block) throw new Error(`UFT: missing ${UFT_EFFECTIVE_BLOCK} salary table`)

  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi
  const rows = [...block.matchAll(trRe)].map((m) => m[1])
  const headerRow = rows.find((r) => />\s*BAC1\s*</i.test(r))
  if (!headerRow) throw new Error('UFT: lane header row not found')
  const laneCells = [...headerRow.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
    parseUftLaneLabel(m[1]),
  )
  const lanes = laneCells.filter((l) => !isUftBlankCell(l) && !/divide/i.test(l))
  if (lanes.length !== 8) throw new Error(`UFT: expected 8 lanes, saw ${lanes.length} (${lanes.join(' | ')})`)

  const laneIds = [
    'bac1',
    'c1-pd',
    'ba30-c2',
    'c2-id',
    'ma-c2-pd',
    'c2-id-pd',
    'ma30-c6',
    'ma30-c6-pd',
  ]

  /** @type {Record<string, {label: string, annual: number, highlight?: 'start' | 'top'}>[]} */
  const byLane = Object.fromEntries(laneIds.map((id, i) => [id, []]))

  for (const row of rows) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
      decodeUftCellText(m[1]),
    )
    if (!cells.length || isUftBlankCell(cells[0])) continue
    const stepLabel = cells[0]
    if (/^L\d+$/i.test(stepLabel) || stepLabel === 'L5') break
    if (!/^\d+[AB]/i.test(stepLabel) && !/\+L\d+/i.test(stepLabel)) continue
    const highlight =
      stepLabel === '1A'
        ? 'start'
        : stepLabel === '8B+L22' || stepLabel === '8B'
          ? 'top'
          : undefined
    for (let i = 0; i < laneIds.length; i++) {
      const annual = parseMoneyToken(cells[i + 1])
      if (annual == null) continue
      byLane[laneIds[i]].push({label: stepLabel, annual, highlight})
    }
  }

  const tracks = laneIds.map((id, i) => ({
    id,
    label: lanes[i] ?? id,
    steps: byLane[id],
  }))
  if (tracks.every((t) => !t.steps.length)) throw new Error('UFT: no step rows parsed')
  return tracks
}

export async function buildUftSchedule() {
  const html = await loadUftScheduleHtml()
  const tracks = parseUftTeacherTable2025(html)
  const stepCount = tracks[0]?.steps.length ?? 0
  const allAnnuals = tracks.flatMap((t) => t.steps.map((s) => s.annual))
  const payMin = Math.min(...allAnnuals)
  const payMax = Math.max(...allAnnuals)
  return {
    id: 'schedule-uft-nyc-teacher',
    listKind: 'school-educator',
    title: 'NYC Public School Teacher (UFT)',
    subtitle: 'NYC DOE · UFT contract 2022–27',
    badge: 'UFT schedule',
    summaryLine: `${formatUsdRange(payMin, payMax)} · ${stepCount} steps & longevity (8 lanes)`,
    payMin,
    payMax,
    sourceUrl: SCHEDULE_SOURCES.uftTeachers,
    sourceLabel: `UFT teacher salary schedule · effective ${UFT_EFFECTIVE_BLOCK} (3.25% increase)`,
    notes:
      'Official UFT/DOE teacher salary schedule: steps 1A–8B, longevity milestones (e.g. 6A+L5), and differential lanes BAC1 through MA+30 C6+PD. Figures are annual salaries from the published table only.',
    tracks,
    searchText:
      'uft nyc doe teacher public school salary schedule pedagogical differential ba ma c2 c6 longevity',
    metroId: 'nyc',
  }
}

export async function buildDsnySchedule() {
  const dest = `${CACHE_DIR}/${SCHEDULE_SOURCES.dsnyNoe.split('/').pop()}`
  await downloadFile(SCHEDULE_SOURCES.dsnyNoe, dest, FETCH_UA)
  const text = (await pdf(await readFile(dest))).text.replace(/\s+/g, ' ')
  const start = parseMoneyToken(
    /minimum salary is \$([0-9,]+)/i.exec(text)?.[1],
  )
  const sixMo = parseMoneyToken(
    /6 months employment, the salary will rise to \$([0-9,]+)/i.exec(text)?.[1],
  )
  const top = parseMoneyToken(
    /reaching \$([0-9,]+) per annum base salary at the completion of five and one half years/i.exec(
      text,
    )?.[1],
  )
  if (!start || !top) throw new Error('DSNY: published salary lines not found in DCAS NOE')
  const steps = [
    {label: 'Starting salary', annual: start, highlight: 'start'},
  ]
  if (sixMo) steps.push({label: 'After 6 months', annual: sixMo})
  steps.push({label: 'After 5½ years (base)', annual: top, highlight: 'top'})
  return {
    id: 'schedule-nyc-dsny-worker',
    listKind: 'ny-state-schedule',
    title: 'DSNY Sanitation Worker',
    subtitle: 'NYC civil service · DCAS exam notice',
    badge: 'NYC civil service',
    summaryLine: `${formatUsdRange(start, top)} · ${steps.length} published milestones`,
    payMin: start,
    payMax: top,
    sourceUrl: SCHEDULE_SOURCES.dsnyNoe,
    sourceLabel: 'NYC DCAS Notice of Examination (Sanitation Worker)',
    notes:
      'Published figures from the official DCAS notice only (starting pay, 6-month rate, and 5½-year base). Longevity payments are listed separately in the notice and are not included here.',
    tracks: [{id: 'sw', label: 'Sanitation Worker', steps}],
    searchText: 'dsny sanitation worker nyc salary',
    metroId: 'nyc',
  }
}