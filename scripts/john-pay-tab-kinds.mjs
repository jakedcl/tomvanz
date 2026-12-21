/** @typedef {import('../src/lib/john-pay/types').UnifiedSearchKind} UnifiedSearchKind */

/** @type {Record<string, UnifiedSearchKind[] | null>} */
export const KIND_FOR_TAB = {
  all: null,
  company: ['company', 'sec-company'],
  exec: ['sec-exec'],
  job: ['job'],
  union: ['prevailing-wage', 'nj-prevailing-wage', 'union-scale'],
  nyc: [
    'nyc',
    'nyc-agency',
    'mta',
    'mta-agency',
    'panynj',
    'panynj-agency',
    'nj',
    'nj-agency',
    'ny-state-schedule',
    'ny-authorities',
    'ny-authorities-agency',
  ],
  federal: [
    'federal',
    'federal-agency',
    'federal-congress',
    'federal-judge',
    'federal-usps',
    'federal-bah',
    'federal-military-base-pay',
    'federal-gs-schedule',
  ],
  healthcare: ['cms-open-payment', 'healthcare-bls'],
  schools: ['school-educator', 'college-scorecard'],
  politics: ['nyc-campaign', 'fec-candidate'],
  sports: ['sports-contract'],
  zip: ['zip-income'],
  nonprofit: ['nonprofit'],
  contracts: ['federal-contract-award', 'federal-contract-recipient', 'nyc-city-contract'],
  compare: null,
}

export const TAB_IDS = [
  'all',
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
  'compare',
]

/**
 * @param {import('../src/lib/john-pay/types').UnifiedSearchRecord[]} records
 * @param {string} tab
 */
export function recordsForTab(records, tab) {
  if (tab === 'compare') return []
  if (tab === 'all') return records
  const kinds = KIND_FOR_TAB[tab]
  const set = kinds ? new Set(kinds) : null
  return records.filter((r) => {
    if (set?.has(r.kind)) return true
    return (r.extraTabs ?? []).includes(tab)
  })
}