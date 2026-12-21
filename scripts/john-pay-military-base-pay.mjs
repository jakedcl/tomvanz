/**
 * Parse 2026 Military Base Pay (DFAS) from NavyCS consolidated chart (monthly basic pay).
 */
import {FETCH_UA, fetchText} from './john-pay-ingest-common.mjs'

const PAY_CHART_URL = 'https://www.navycs.com/charts/2026-military-pay-chart.html'
const SOURCE_LABEL = '2026 Military Base Pay (DFAS)'

export const GRADE_ORDER = [
  ...['E-1', 'E-2', 'E-3', 'E-4', 'E-5', 'E-6', 'E-7', 'E-8', 'E-9'],
  ...['W-1', 'W-2', 'W-3', 'W-4', 'W-5'],
  ...['O-1', 'O-2', 'O-3', 'O-4', 'O-5', 'O-6', 'O-7', 'O-8', 'O-9', 'O-10'],
]

function parseMoneyCell(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}

function yosHeaderToLabel(header) {
  const h = header.replace(/\s+/g, ' ').trim()
  if (/less than\s*2|under\s*2/i.test(h)) return '<2'
  const over = /over\s+(\d+)/i.exec(h)
  if (over) return over[1]
  return h
}

function parsePayTableYosLabels(tableHtml) {
  const thead = tableHtml.match(/<thead[\s\S]*?<\/thead>/i)?.[0] ?? ''
  const headers = [...thead.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)]
    .map((m) => m[1].replace(/<[^>]+>/g, '').trim())
    .filter(Boolean)
  return headers
    .filter((h) => !/^pay grade$/i.test(h) && !/^years of service$/i.test(h))
    .map(yosHeaderToLabel)
}

/**
 * NavyCS splits the DFAS chart across multiple HTML tables; merge columns in order per grade.
 * @returns {Map<string, number[]>}
 */
export function extractGradeTables(html) {
  /** @type {Map<string, number[]>} */
  const series = new Map()
  /** @type {Map<string, string[]>} */
  const yosLabels = new Map()
  const tableRe = /<table[\s\S]*?<\/table>/gi
  let tm
  while ((tm = tableRe.exec(html)) !== null) {
    const block = tm[0]
    if (!/<th[^>]*scope="row"/i.test(block)) continue
    const colLabels = parsePayTableYosLabels(block)
    const rowRe = /<tr[\s\S]*?<\/tr>/gi
    let rm
    while ((rm = rowRe.exec(block)) !== null) {
      const row = rm[0]
      const gradeMatch = row.match(/<th[^>]*scope="row"[^>]*>([^<]+)/i)
      if (!gradeMatch) continue
      let grade = gradeMatch[1].replace(/<[^>]+>/g, '').trim()
      grade = grade.replace(/\s+/g, ' ').split(/\s/)[0]
      if (!/^(E|W|O)-\d{1,2}$/i.test(grade)) continue
      grade = grade.toUpperCase()
      const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) =>
        parseMoneyCell(m[1].replace(/<[^>]+>/g, '')),
      )
      const nums = cells.filter((v) => v != null)
      if (!nums.length) continue
      const prev = series.get(grade) ?? []
      const prevLabels = yosLabels.get(grade) ?? []
      const labelsForRow = colLabels.slice(0, nums.length)
      series.set(grade, prev.concat(nums))
      yosLabels.set(grade, prevLabels.concat(labelsForRow))
    }
  }
  series.yosLabelsByGrade = yosLabels
  return series
}

function pickPaySteps(monthlies) {
  if (!monthlies.length) return null
  const uniq = [...monthlies]
  const start = uniq[0]
  const top = uniq[uniq.length - 1]
  const midIdx = Math.min(4, uniq.length - 1)
  const mid = uniq[midIdx]
  return {payStartMonthly: start, payMidMonthly: mid, payTopMonthly: top}
}

/**
 * @returns {Promise<{rows: object[], sourceUrl: string, sourceLabel: string}>}
 */
export async function buildMilitaryBasePayRows() {
  const html = await fetchText(PAY_CHART_URL, FETCH_UA)
  if (!/2026 Military Pay Chart/i.test(html)) {
    console.warn('  military pay: could not verify 2026 chart title in HTML')
  }
  const series = extractGradeTables(html)
  const rows = []
  for (const grade of GRADE_ORDER) {
    const steps = pickPaySteps(series.get(grade) ?? [])
    if (!steps) continue
    const {payStartMonthly, payMidMonthly, payTopMonthly} = steps
    const role =
      grade.startsWith('E-')
        ? `Enlisted ${grade}`
        : grade.startsWith('W-')
          ? `Warrant Officer ${grade}`
          : `Officer ${grade}`
    const id = `mil-base-${grade.toLowerCase()}`
    rows.push({
      id,
      grade,
      role,
      subtitle: `${SOURCE_LABEL} · monthly basic pay (taxable)`,
      payStartMonthly,
      payMidMonthly,
      payTopMonthly,
      payStartAnnual: Math.round(payStartMonthly * 12),
      payMidAnnual: Math.round(payMidMonthly * 12),
      payTopAnnual: Math.round(payTopMonthly * 12),
      sourceUrl: PAY_CHART_URL,
      sourceLabel: SOURCE_LABEL,
    })
  }

  if (rows.length < 20) throw new Error(`Military base pay: expected 20+ grades, got ${rows.length}`)

  for (const row of rows) {
    for (const label of ['payStartAnnual', 'payMidAnnual', 'payTopAnnual']) {
      const v = row[label]
      if (v < 20_000 || v > 260_000) {
        throw new Error(`Military ${row.grade} ${label} ${v} outside $20k–$260k`)
      }
    }
    if (!(row.payStartAnnual <= row.payMidAnnual && row.payMidAnnual <= row.payTopAnnual)) {
      throw new Error(`Military ${row.grade}: annual steps not ordered`)
    }
  }

  return {rows, sourceUrl: PAY_CHART_URL, sourceLabel: SOURCE_LABEL}
}