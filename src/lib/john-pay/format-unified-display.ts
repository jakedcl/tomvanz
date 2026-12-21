import {
  formatFederalAgencyLabel,
  formatFederalOccupationLabel,
  formatNycAgencyLabel,
  formatNycJobTitle,
  humanizeLabel,
} from '@/components/john-pay/display'
import {formatNonprofitName} from '@/lib/john-pay/company-display'
import type {UnifiedSearchRecord} from '@/lib/john-pay/types'

export function formatUnifiedRecordDisplay(
  record: Pick<UnifiedSearchRecord, 'kind' | 'title' | 'subtitle'>,
): {title: string; subtitle: string | null} {
  if (record.kind === 'nyc') {
    return {
      title: formatNycJobTitle(record.title),
      subtitle: record.subtitle ? formatNycAgencyLabel(record.subtitle) : null,
    }
  }
  if (record.kind === 'nyc-agency') {
    return {
      title: formatNycAgencyLabel(record.title),
      subtitle: record.subtitle,
    }
  }
  if (record.kind === 'federal-agency') {
    return {
      title: formatFederalAgencyLabel(record.title),
      subtitle: record.subtitle,
    }
  }
  if (record.kind === 'federal') {
    return {
      title: formatFederalOccupationLabel(record.title),
      subtitle: record.subtitle ? formatFederalAgencyLabel(record.subtitle) : null,
    }
  }
  if (record.kind === 'company' || record.kind === 'sec-company') {
    return {
      title: humanizeLabel(record.title),
      subtitle: record.subtitle,
    }
  }
  if (record.kind === 'nonprofit') {
    return {
      title: formatNonprofitName(record.title),
      subtitle: record.subtitle,
    }
  }
  if (record.kind === 'prevailing-wage') {
    return {title: record.title, subtitle: record.subtitle}
  }
  if (record.kind === 'ny-state-schedule') {
    return {title: record.title, subtitle: record.subtitle}
  }
  if (
    record.kind === 'mta' ||
    record.kind === 'panynj' ||
    record.kind === 'nj' ||
    record.kind === 'mta-agency' ||
    record.kind === 'panynj-agency' ||
    record.kind === 'nj-agency'
  ) {
    return {title: record.title, subtitle: record.subtitle}
  }
  return {title: record.title, subtitle: record.subtitle}
}