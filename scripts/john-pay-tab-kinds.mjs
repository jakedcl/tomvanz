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
  ],
  healthcare: ['cms-open-payment', 'healthcare-bls'],
  schools: ['school-educator', 'college-scorecard'],
  politics: ['nyc-campaign', 'fec-candidate'],
  sports: ['sports-contract'],
  zip: ['zip-income'],
  nonprofit: ['nonprofit'],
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
]

/**
 * @param {import('../src/lib/john-pay/types').UnifiedSearchRecord[]} records
 * @param {string} tab
 */
export function recordsForTab(records, tab) {
  const kinds = KIND_FOR_TAB[tab]
  if (!kinds) return records
  const set = new Set(kinds)
  return records.filter((r) => set.has(r.kind))
}