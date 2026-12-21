import type {DatasetFilter} from '@/lib/john-pay/unified-search-logic'
import type {UnifiedSearchKind, UnifiedSearchRecord} from '@/lib/john-pay/types'

const KIND_PRIMARY_TAB: Partial<Record<UnifiedSearchKind, DatasetFilter>> = {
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

export function primaryTabForKind(kind: UnifiedSearchKind): DatasetFilter | null {
  return KIND_PRIMARY_TAB[kind] ?? null
}

export function recordBelongsToTab(
  record: Pick<UnifiedSearchRecord, 'kind' | 'extraTabs'>,
  tab: DatasetFilter,
): boolean {
  if (tab === 'compare') return false
  if (tab === 'all') return true
  const primary = primaryTabForKind(record.kind)
  if (primary === tab) return true
  return (record.extraTabs ?? []).includes(tab)
}

export function showUnionMembershipPill(
  record: Pick<UnifiedSearchRecord, 'tags'>,
  dataset: DatasetFilter,
): boolean {
  if (dataset === 'union') return false
  return (record.tags ?? []).includes('union')
}