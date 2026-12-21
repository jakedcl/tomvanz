import {formatUnifiedRecordDisplay} from '@/lib/john-pay/format-unified-display'
import {formatUsd, formatUsdCompact, formatUsdShort} from '@/components/john-pay/format'
import type {UnifiedSearchKind, UnifiedSearchRecord} from '@/lib/john-pay/types'

export function sourcePillKey(record: Pick<UnifiedSearchRecord, 'kind' | 'id' | 'badge'>): string {
  if (record.kind === 'company' || record.kind === 'sec-company') return 'company'
  if (record.kind === 'nyc' || record.kind === 'nyc-agency') return 'nyc'
  if (
    record.kind === 'mta' ||
    record.kind === 'mta-agency' ||
    record.kind === 'panynj' ||
    record.kind === 'panynj-agency' ||
    record.kind === 'nj' ||
    record.kind === 'nj-agency' ||
    record.kind === 'ny-state-schedule' ||
    record.kind === 'ny-authorities' ||
    record.kind === 'ny-authorities-agency'
  ) {
    return 'nyc'
  }
  if (
    record.kind === 'federal' ||
    record.kind === 'federal-agency' ||
    record.kind === 'federal-congress' ||
    record.kind === 'federal-judge' ||
    record.kind === 'federal-usps' ||
    record.kind === 'federal-bah' ||
    record.kind === 'federal-military-base-pay'
  ) {
    return 'federal'
  }
  if (record.kind === 'zip-income') return 'default'
  if (record.kind === 'nonprofit') return 'nonprofit'
  if (record.kind === 'prevailing-wage') return 'bls'
  if (record.kind === 'job') {
    return record.id.startsWith('bls-job:') || record.badge === 'BLS' ? 'bls' : 'h1b'
  }
  return 'default'
}

export function formatVolumeLabel(kind: UnifiedSearchKind, count: number | null | undefined): string | null {
  if (count == null || !Number.isFinite(count)) return null
  const n = Math.round(count)
  switch (kind) {
    case 'nyc':
    case 'nyc-agency':
    case 'mta':
    case 'mta-agency':
    case 'panynj':
    case 'panynj-agency':
    case 'nj':
    case 'nj-agency':
      return n === 1 ? '1 employee' : `${n.toLocaleString('en-US')} employees`
    case 'ny-authorities':
    case 'ny-authorities-agency':
      return n === 1 ? '1 employee' : `${n.toLocaleString('en-US')} employees`
    case 'federal':
    case 'federal-agency':
      return n === 1 ? '1 worker' : `${n.toLocaleString('en-US')} workers`
    case 'job':
      return n === 1 ? '1 U.S. job' : `${n.toLocaleString('en-US')} U.S. jobs`
    case 'prevailing-wage':
      return n != null ? '2,080 hr FTE' : null
    case 'company':
    case 'sec-company':
      return n === 1 ? '1 H-1B filing' : `${n.toLocaleString('en-US')} H-1B filings`
    default:
      return null
  }
}

function payCaption(record: UnifiedSearchRecord): string {
  switch (record.kind) {
    case 'nyc':
    case 'nyc-agency':
    case 'mta':
    case 'mta-agency':
    case 'panynj':
    case 'panynj-agency':
    case 'nj':
    case 'nj-agency':
      return 'avg total pay'
    case 'prevailing-wage':
    case 'nj-prevailing-wage':
      return 'hourly package'
    case 'union-scale':
      return (record.pay ?? 0) > 0 && (record.pay ?? 0) < 500 ? 'hourly package' : 'annual pay'
    case 'sec-exec':
      return 'total comp'
    case 'sports-contract':
      return 'annual salary'
    case 'ny-state-schedule':
      return 'pay schedule'
    case 'federal':
    case 'federal-agency':
    case 'federal-judge':
      return 'avg salary'
    case 'federal-congress':
      return 'annual pay'
    case 'federal-usps':
      return 'top step pay'
    case 'federal-bah':
      return 'annualized BAH'
    case 'federal-military-base-pay':
      return 'top base pay (annual)'
    case 'cms-open-payment':
      return 'total payments'
    case 'healthcare-bls':
      return 'median wage'
    case 'school-educator':
      return (record.pay ?? 0) >= 20_000 ? 'annual pay' : 'avg total pay'
    case 'college-scorecard':
      return 'median earnings'
    case 'nyc-campaign':
      return 'net contributions'
    case 'fec-candidate':
      return 'total receipts'
    case 'federal-contract-award':
    case 'federal-contract-recipient':
      return 'obligated'
    case 'nyc-city-contract':
      return 'contract value'
    case 'zip-income':
      return 'avg AGI'
    case 'job':
      return 'median base'
    case 'nonprofit':
      return 'officer & director comp'
    case 'company':
    case 'sec-company':
      return 'median base'
    default:
      return ''
  }
}

export function unifiedResultHeadline(record: UnifiedSearchRecord): {
  value: string
  caption: string
} {
  const revPerEmp = record.sortKeys.revPerEmp
  if (record.kind === 'sec-company' && revPerEmp != null && revPerEmp > 0) {
    return {value: formatUsdShort(revPerEmp), caption: 'rev / employee'}
  }
  if (
    record.kind === 'company' &&
    record.pay == null &&
    revPerEmp != null &&
    revPerEmp > 0
  ) {
    return {value: formatUsdShort(revPerEmp), caption: 'rev / employee'}
  }

  if (record.pay == null) {
    return {value: '—', caption: ''}
  }

  const useCompact =
    record.kind === 'nonprofit' ||
    record.kind === 'sec-exec' ||
    record.kind === 'sports-contract' ||
    record.kind === 'cms-open-payment' ||
    record.kind === 'fec-candidate' ||
    record.kind === 'nyc-campaign' ||
    record.kind === 'federal-contract-award' ||
    record.kind === 'federal-contract-recipient' ||
    record.kind === 'nyc-city-contract' ||
    (record.pay >= 1_000_000 &&
      record.kind !== 'nyc' &&
      record.kind !== 'nyc-agency' &&
      record.kind !== 'federal' &&
      record.kind !== 'federal-agency')
  return {
    value: useCompact ? formatUsdCompact(record.pay) : formatUsd(record.pay),
    caption: payCaption(record),
  }
}

export function unifiedResultMetaLine(record: UnifiedSearchRecord): string | null {
  if (
    record.kind === 'nyc-agency' ||
    record.kind === 'mta-agency' ||
    record.kind === 'panynj-agency' ||
    record.kind === 'nj-agency' ||
    record.kind === 'ny-authorities-agency' ||
    record.kind === 'federal-agency'
  ) {
    const agencyParts: string[] = []
    const vol = formatVolumeLabel(record.kind, record.records)
    if (vol) agencyParts.push(vol)
    if (record.subtitle) agencyParts.push(record.subtitle)
    if (
      (record.kind === 'nyc-agency' ||
        record.kind === 'mta-agency' ||
        record.kind === 'panynj-agency' ||
        record.kind === 'nj-agency' ||
        record.kind === 'ny-authorities-agency') &&
      record.secondaryStat != null &&
      record.secondaryStat > 0
    ) {
      agencyParts.push(`avg OT ${formatUsdShort(record.secondaryStat)}`)
    }
    return agencyParts.length ? agencyParts.join(' · ') : null
  }

  const rowDisplay = formatUnifiedRecordDisplay(record)
  const parts: string[] = []
  if (rowDisplay.subtitle) parts.push(rowDisplay.subtitle)

  if (
    record.kind === 'nyc' ||
    record.kind === 'mta' ||
    record.kind === 'panynj' ||
    record.kind === 'nj' ||
    record.kind === 'federal' ||
    record.kind === 'job' ||
    record.kind === 'prevailing-wage'
  ) {
    const vol = formatVolumeLabel(record.kind, record.records)
    if (vol) parts.push(vol)
  }

  if (record.kind === 'nonprofit' && record.records != null && record.records > 0) {
    const subtitleHasRevenue = (record.subtitle ?? '').toLowerCase().includes('revenue')
    if (!subtitleHasRevenue) parts.push(`${formatUsdCompact(record.records)} revenue`)
  }

  if (record.kind === 'company' || record.kind === 'sec-company') {
    if (record.secondaryLabel && record.secondaryLabel.includes('CEO ratio')) {
      parts.push(record.secondaryLabel)
    } else if (
      record.secondaryLabel?.includes('rev/employee') &&
      record.pay != null &&
      record.sortKeys.revPerEmp
    ) {
      parts.push(record.secondaryLabel)
    }
  }

  return parts.length ? parts.join(' · ') : null
}