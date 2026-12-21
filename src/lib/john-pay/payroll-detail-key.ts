import type {RegionalPayrollRow} from '@/lib/john-pay/types'

export function payrollDetailKey(
  row: Pick<RegionalPayrollRow, 'agency' | 'agencyKey' | 'title'>,
): string {
  const scope = (row.agencyKey ?? row.agency).trim()
  return `${scope}::${row.title.trim()}`
}