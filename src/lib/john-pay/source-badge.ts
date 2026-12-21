import type {UnifiedSearchKind, UnifiedSearchRecord} from '@/lib/john-pay/types'

/** Plain-English badge for search dropdown and lists. */
export function sourceBadgeLabel(record: Pick<UnifiedSearchRecord, 'kind' | 'id' | 'badge'>): string {
  if (record.kind === 'company' || record.kind === 'sec-company') return 'Company'
  if (record.kind === 'nyc-agency') return 'NYC Agency'
  if (record.kind === 'mta-agency') return 'MTA Agency'
  if (record.kind === 'panynj-agency') return 'Port Authority'
  if (record.kind === 'nj-agency') return 'NJ Agency'
  if (record.kind === 'federal-agency') return 'Federal Agency'
  if (record.kind === 'nyc') return 'NYC'
  if (record.kind === 'mta') return 'MTA'
  if (record.kind === 'panynj') return 'Port Authority'
  if (record.kind === 'nj') return 'NJ'
  if (record.kind === 'ny-state-schedule') return 'NY State scale'
  if (record.kind === 'prevailing-wage') return 'NYC prevailing'
  if (record.kind === 'nj-prevailing-wage') return 'NJ prevailing'
  if (record.kind === 'union-scale') return 'Union scale'
  if (record.kind === 'sec-exec') return 'SEC exec'
  if (record.kind === 'sports-contract') return record.badge ?? 'Sports'
  if (record.kind === 'federal') return 'Federal'
  if (record.kind === 'federal-congress') return 'Congress'
  if (record.kind === 'federal-judge') return 'Judges'
  if (record.kind === 'federal-usps') return 'USPS'
  if (record.kind === 'federal-bah') return 'Military BAH'
  if (record.kind === 'federal-military-base-pay') return 'Military base pay'
  if (record.kind === 'federal-gs-schedule') return 'Federal GS'
  if (record.kind === 'ny-authorities' || record.kind === 'ny-authorities-agency') return 'NY Authorities'
  if (record.kind === 'cms-open-payment') return 'Open Payments'
  if (record.kind === 'healthcare-bls') return 'Healthcare BLS'
  if (record.kind === 'school-educator') return 'Educator pay'
  if (record.kind === 'college-scorecard') return 'College Scorecard'
  if (record.kind === 'nyc-campaign') return 'NYC CFB'
  if (record.kind === 'fec-candidate') return 'FEC'
  if (record.kind === 'federal-contract-award') return 'USASpending'
  if (record.kind === 'federal-contract-recipient') return 'USASpending'
  if (record.kind === 'nyc-city-contract') return 'Checkbook NYC'
  if (record.kind === 'zip-income') return 'IRS ZIP'
  if (record.kind === 'nonprofit') return 'NONPROFIT'
  if (record.kind === 'job') {
    if (record.id.startsWith('bls-job:') || record.badge === 'BLS') return 'BLS Job'
    return 'H-1B Job'
  }
  switch (record.kind as UnifiedSearchKind) {
    default:
      return 'Pay'
  }
}