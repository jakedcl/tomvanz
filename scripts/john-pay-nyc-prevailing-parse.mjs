/**
 * Parse NYC Comptroller §220 / §230 prevailing wage PDF text into trade rows.
 */

import {slugify} from './john-pay-ingest-common.mjs'

const CONSTRUCTION_SOURCE =
  'https://comptroller.nyc.gov/wp-content/uploads/2026/07/Construction_Worker_Schedule-2026-2027.pdf'
const BUILDING_SERVICE_SOURCE =
  'https://comptroller.nyc.gov/wp-content/uploads/2026/06/BuildingServiceEmployeeSchedule-2026-2027.pdf'

export {CONSTRUCTION_SOURCE, BUILDING_SERVICE_SOURCE}

function parseMoney(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function humanizeTradeTitle(raw) {
  let t = raw
    .replace(/\s+/g, ' ')
    .replace(/\.{3,}.*/g, '')
    .trim()
  if (!t) return ''
  if (t === t.toUpperCase() && t.length > 4) {
    t = t
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\bAnd\b/g, 'and')
      .replace(/\bOf\b/g, 'of')
      .replace(/\bThe\b/g, 'the')
      .replace(/\bHvac\b/g, 'HVAC')
      .replace(/\bIi\b/g, 'II')
      .replace(/\bIii\b/g, 'III')
      .replace(/\bIv\b/g, 'IV')
  }
  return t.replace(/\s+/g, ' ').trim()
}

const PREVAILING_REF_DATE = new Date('2026-12-21T12:00:00Z')

function parseMDY(s) {
  const [m, d, y] = String(s).split('/').map(Number)
  return new Date(y, m - 1, d)
}

function periodContainsRef(start, end) {
  const s = parseMDY(start)
  const e = parseMDY(end)
  return PREVAILING_REF_DATE >= s && PREVAILING_REF_DATE <= e
}

function isWageNoiseLine(line) {
  if (/\$[0-9]/.test(line)) return true
  if (/wage rate|supplemental benefit|new hire|per hour|months of employment/i.test(line)) return true
  if (/^Page \d+ of \d+/i.test(line)) return true
  if (/PUBLISH DATE|EFFECTIVE PERIOD|OFFICE OF THE COMPTROLLER/i.test(line)) return true
  if (/^PERIOD:/i.test(line)) return true
  return false
}

function isInvalidTradeTitle(title) {
  if (!title || title.length < 3) return true
  if (/PUBLISH DATE|EFFECTIVE PERIOD|OFFICE OF THE COMPTROLLER|PREVAILING WAGE SCHEDULE/i.test(title)) {
    return true
  }
  if (/Page \d+ of \d+/i.test(title)) return true
  if (title.length > 95 && !/^Building Class\b/i.test(title)) return true
  if (/^(Performs|Packs|Installs|Operates|Assists|Maintains|Cleans|Erects|Dismantles)\b/i.test(title)) {
    return true
  }
  if ((title.match(/\./g) ?? []).length >= 2 && title.length > 60) return true
  if (/\bregardless of size\b/i.test(title)) return true
  return false
}

function looksLikeEquipmentDescription(line) {
  if (line.length > 120) return true
  return /tons|capacity|manufacturer|rubber tired|operation of|machines of|similar nature|assist the/i.test(
    line,
  )
}

function extractTitleBefore(before) {
  const lines = before.split('\n').map((l) => l.trim())
  let i = lines.length - 1
  while (i >= 0 && !lines[i]) i--
  while (i >= 0 && lines[i] && looksLikeEquipmentDescription(lines[i])) i--
  while (i >= 0 && !lines[i]) i--

  const titleParts = []
  for (; i >= 0; i--) {
    const line = lines[i]
    if (!line) {
      if (titleParts.length) break
      continue
    }
    if (/^Effective Period:/i.test(line)) continue
    if (isWageNoiseLine(line)) continue
    if (/\.{4,}/.test(line)) break
    if (/^OFFICE OF THE COMPTROLLER/i.test(line)) break
    if (/^PUBLISHED/i.test(line)) break
    if (/^--+/.test(line)) break
    if (looksLikeEquipmentDescription(line)) break
    titleParts.unshift(line)
    if (titleParts.length >= 4) break
  }
  const joined = titleParts.join(' · ').replace(/\s+/g, ' ').trim()
  if (joined.length < 3) return null
  if (/PREVAILING WAGE SCHEDULE/i.test(joined)) return null
  if (/^Page \d+ of \d+/i.test(joined)) return null
  const title = humanizeTradeTitle(joined)
  if (isInvalidTradeTitle(title)) return null
  return title
}

function parseWagesFromSlice(slice) {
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

/**
 * @param {string} text pdf-parse text
 * @param {{ scheduleLabel: string, scheduleTag: string, sourceUrl: string }} meta
 */
export function parsePrevailingWagePdfText(text, meta) {
  const periodRe =
    /Effective Period:\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/gi
  const byTitleKey = new Map()

  let m
  while ((m = periodRe.exec(text)) !== null) {
    const periodStart = m[1]
    const periodEnd = m[2]
    const before = text.slice(Math.max(0, m.index - 1400), m.index)
    const titleRaw = extractTitleBefore(before)
    if (!titleRaw) continue
    const slice = text.slice(m.index, m.index + 900)
    const wages = parseWagesFromSlice(slice)
    if (!wages) continue

    const titleKey = `${meta.scheduleTag}::${titleRaw.toLowerCase()}`
    const existing = byTitleKey.get(titleKey)
    const rankFor = (start, end) => {
      if (periodContainsRef(start, end)) return 3
      if (start === '7/1/2026') return 2
      return 1
    }
    if (existing) {
      const newRank = rankFor(periodStart, periodEnd)
      const oldEnd =
        existing.periodEnd ??
        existing.effectiveLabel?.split('–')[1]?.trim()?.split(/\s/)[0] ??
        ''
      const oldRank = rankFor(existing.periodStart, oldEnd)
      if (newRank < oldRank) continue
      if (newRank === oldRank && existing.periodStart <= periodStart) continue
    }

    const id = slugify(`${meta.scheduleTag}-${titleRaw}`)
    byTitleKey.set(titleKey, {
      id,
      trade: titleRaw,
      ...wages,
      effectiveLabel: `${periodStart} – ${periodEnd}`,
      periodStart,
      periodEnd,
      scheduleLabel: meta.scheduleLabel,
      scheduleTag: meta.scheduleTag,
      sourceUrl: meta.sourceUrl,
    })
  }

  const rows = [...byTitleKey.values()].sort((a, b) => a.trade.localeCompare(b.trade))
  const ids = new Set()
  for (const row of rows) {
    let id = row.id
    let n = 2
    while (ids.has(id)) {
      id = `${row.id}-${n}`
      n++
    }
    row.id = id
    ids.add(id)
  }
  return rows
}

/** Building §230 rows often bundle Elevator Operator with cleaner titles — expose a clean alias row. */
export function expandPrevailingAliasRows(rows) {
  const out = [...rows]
  /** Headline pay rounds to whole dollars — avoid twin $48 rows for Class A/B aliases. */
  const elevatorAliasSeen = new Set()
  for (const row of rows) {
    if (row.scheduleTag !== '230') continue
    if (!/\bElevator Operator\b/i.test(row.trade)) continue
    if (/^Elevator Operator\b/i.test(row.trade.trim())) continue
    const displayPayKey = `${row.scheduleTag}:${Math.round(row.hourlyTotal ?? 0)}`
    if (elevatorAliasSeen.has(displayPayKey)) continue
    elevatorAliasSeen.add(displayPayKey)
    out.push({
      ...row,
      id: `${row.id}-elevator-operator`,
      trade: 'Elevator Operator',
    })
  }
  return out
}

export function mergePrevailingSchedules(constructionRows, buildingServiceRows) {
  const rows = expandPrevailingAliasRows([...constructionRows, ...buildingServiceRows])
  const ids = new Set()
  for (const row of rows) {
    if (ids.has(row.id)) throw new Error(`duplicate prevailing id ${row.id}`)
    ids.add(row.id)
  }
  return {
    generatedAt: new Date().toISOString(),
    sources: {
      construction: CONSTRUCTION_SOURCE,
      buildingService: BUILDING_SERVICE_SOURCE,
    },
    effectivePeriod: '2026-07-01 — 2027-06-30',
    rows,
  }
}