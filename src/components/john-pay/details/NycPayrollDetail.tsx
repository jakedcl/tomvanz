'use client'

import {
  formatNycAgencyLabel,
  formatNycJobTitle,
} from '@/components/john-pay/display'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {NycPayrollRow} from '@/lib/john-pay/types'

export function NycPayrollDetail({
  row,
  fiscalYear,
  sourceUrl,
}: {
  row: NycPayrollRow
  fiscalYear: number
  sourceUrl: string
}) {
  const showTotal = row.avgTotalPay ?? row.avgBaseSalary

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{formatNycJobTitle(row.title)}</h2>
      <p className="jp-muted">{formatNycAgencyLabel(row.agency)}</p>
      <SourceLine>
        NYC Open Data citywide payroll · fiscal year {fiscalYear} · active full-time employees (
        <a href={sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official dataset
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Avg total pay</div>
          <div className="jp-stat-value">{formatUsd(showTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Headcount</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Avg base salary</div>
          <div className="jp-stat-value">{formatUsd(row.avgBaseSalary)}</div>
        </div>
        {row.avgOvertime != null && row.avgOvertime > 0 ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Avg overtime</div>
            <div className="jp-stat-value">{formatUsd(row.avgOvertime)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
