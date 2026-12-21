import type {UnifiedSearchKind, UnifiedSearchRecord} from '@/lib/john-pay/types'

/** Plain-English badge for search dropdown and lists. */
export function sourceBadgeLabel(record: Pick<UnifiedSearchRecord, 'kind' | 'id' | 'badge'>): string {
  if (record.kind === 'company' || record.kind === 'sec-company') return 'Company'
  if (record.kind === 'nyc-agency') return 'NYC Agency'
  if (record.kind === 'federal-agency') return 'Federal Agency'
  if (record.kind === 'nyc') return 'NYC Payroll'
  if (record.kind === 'federal') return 'Federal'
  if (record.kind === 'nonprofit') return 'Nonprofit'
  if (record.kind === 'job') {
    if (record.id.startsWith('bls-job:') || record.badge === 'BLS') return 'BLS Job'
    return 'H-1B Job'
  }
  switch (record.kind as UnifiedSearchKind) {
    default:
      return 'Pay'
  }
}