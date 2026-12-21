/**
 * Cross-tab membership for Money API search records (one canonical row, multiple tab chunks).
 */

/** Secondary dataset tab ids (excluding all / compare). */
export const MULTITAB_TAB_IDS = [
  'company',
  'exec',
  'job',
  'union',
  'nyc',
  'federal',
  'healthcare',
  'schools',
  'politics',
  'sports',
  'zip',
  'nonprofit',
  'contracts',
]

/** @typedef {import('../src/lib/john-pay/types').UnifiedSearchKind} UnifiedSearchKind */

/** @type {Partial<Record<UnifiedSearchKind, string>>} */
const PRIMARY_TAB_BY_KIND = {
  company: 'company',
  'sec-company': 'company',
  'sec-exec': 'exec',
  job: 'job',
  'prevailing-wage': 'union',
  'nj-prevailing-wage': 'union',
  'union-scale': 'union',
  nyc: 'nyc',
  'nyc-agency': 'nyc',
  mta: 'nyc',
  'mta-agency': 'nyc',
  panynj: 'nyc',
  'panynj-agency': 'nyc',
  nj: 'nyc',
  'nj-agency': 'nyc',
  'ny-state-schedule': 'nyc',
  'ny-authorities': 'nyc',
  'ny-authorities-agency': 'nyc',
  federal: 'federal',
  'federal-agency': 'federal',
  'federal-congress': 'federal',
  'federal-judge': 'federal',
  'federal-usps': 'federal',
  'federal-bah': 'federal',
  'federal-military-base-pay': 'federal',
  'federal-gs-schedule': 'federal',
  'cms-open-payment': 'healthcare',
  'healthcare-bls': 'healthcare',
  'school-educator': 'schools',
  'college-scorecard': 'schools',
  'nyc-campaign': 'politics',
  'fec-candidate': 'politics',
  'sports-contract': 'sports',
  'zip-income': 'zip',
  nonprofit: 'nonprofit',
  'federal-contract-award': 'contracts',
  'federal-contract-recipient': 'contracts',
  'nyc-city-contract': 'contracts',
}

/** @type {Record<string, string[]>} */
export const PAY_SCHEDULE_EXTRA_TABS = {
  'schedule-uft-nyc-teacher': ['union', 'nyc'],
  'schedule-fdny-firefighter': ['nyc'],
  'schedule-nyc-nypd-officer': ['union'],
  'schedule-nyc-dsny-worker': ['union'],
  'schedule-ny-state-pef': ['union'],
  'schedule-ny-state-csea': ['union'],
  'schedule-ny-state-trooper': ['union'],
  'schedule-usps-apwu': ['union'],
  'schedule-usps-nalc': ['union'],
}

/** Pay schedules that carry the union tag (Union pill outside Unions tab). */
export const PAY_SCHEDULE_UNION_IDS = new Set([
  'schedule-uft-nyc-teacher',
  'schedule-fdny-firefighter',
  'schedule-nyc-nypd-officer',
  'schedule-nyc-dsny-worker',
  'schedule-ny-state-pef',
  'schedule-ny-state-csea',
  'schedule-ny-state-trooper',
  'schedule-usps-apwu',
  'schedule-usps-nalc',
  'schedule-ups-teamsters',
  'schedule-uaw-gm',
])

const HOSPITAL_NONPROFIT_RE =
  /\b(hospital|health system|medical center|medical centre|clinic)\b/i
const NY_NONPROFIT_RE =
  /\b(new york|nyc|brooklyn|queens|bronx|manhattan|mount sinai|nyu langone|montefiore|northwell)\b/i

/**
 * @param {UnifiedSearchKind} kind
 * @returns {string | null}
 */
export function primaryTabForKind(kind) {
  return PRIMARY_TAB_BY_KIND[kind] ?? null
}

/**
 * @param {{ kind: UnifiedSearchKind, extraTabs?: string[] | null }} record
 * @param {string} tab
 */
export function recordBelongsToTab(record, tab) {
  if (tab === 'compare') return false
  if (tab === 'all') return true
  if (primaryTabForKind(record.kind) === tab) return true
  return (record.extraTabs ?? []).includes(tab)
}

/**
 * @param {object} record
 * @returns {object}
 */
export function enrichRecordMultitab(record) {
  const primary = primaryTabForKind(record.kind)
  /** @type {Set<string>} */
  const extra = new Set(record.extraTabs ?? [])

  const scheduleExtras = PAY_SCHEDULE_EXTRA_TABS[record.detailKey]
  if (scheduleExtras) {
    for (const t of scheduleExtras) extra.add(t)
  }

  if (record.kind === 'nonprofit' && HOSPITAL_NONPROFIT_RE.test(record.title ?? '')) {
    extra.add('healthcare')
    const blob = `${record.title} ${record.searchText ?? ''}`
    if (NY_NONPROFIT_RE.test(blob)) extra.add('nyc')
  }

  if (record.kind === 'college-scorecard' && /\bCUNY\b/i.test(record.title ?? '')) {
    extra.add('nyc')
  }

  if (primary) extra.delete(primary)

  /** @type {Set<string>} */
  const tags = new Set(record.tags ?? [])
  if (PAY_SCHEDULE_UNION_IDS.has(record.detailKey)) tags.add('union')
  if (record.kind === 'union-scale' || record.kind === 'prevailing-wage') tags.add('union')

  const extraTabs = [...extra].filter((t) => MULTITAB_TAB_IDS.includes(t)).sort()
  const tagList = [...tags].sort()

  const out = {...record}
  if (extraTabs.length) out.extraTabs = extraTabs
  else delete out.extraTabs
  if (tagList.length) out.tags = tagList
  else delete out.tags
  return out
}