import {unifiedResultHeadline} from '@/lib/john-pay/unified-result-row'
import type {UnifiedSearchRecord} from '@/lib/john-pay/types'

export function payAmountForCompare(record: UnifiedSearchRecord): number | null {
  if (record.pay != null && record.pay > 0) return record.pay
  const rev = record.sortKeys.revPerEmp
  if (rev != null && rev > 0) return rev
  return null
}

export function formatPayMultiple(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return '—'
  if (ratio >= 1) return `${ratio.toFixed(1)}×`
  return `${(1 / ratio).toFixed(1)}× smaller`
}

/** Ratio of max pay to min pay across selected records (headline figure). */
export function compareMultiple(records: UnifiedSearchRecord[]): string | null {
  const amounts = records
    .map(payAmountForCompare)
    .filter((n): n is number => n != null && n > 0)
  if (amounts.length < 2) return null
  const max = Math.max(...amounts)
  const min = Math.min(...amounts)
  if (min <= 0) return null
  return formatPayMultiple(max / min)
}

export function compareHeadline(record: UnifiedSearchRecord): {value: string; caption: string} {
  return unifiedResultHeadline(record)
}