'use client'

import {formatNjJobTitle, formatNycJobTitle} from '@/components/john-pay/display'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {RegionalPayrollRow} from '@/lib/john-pay/types'

export function RegionalPayrollDetail({
  row,
  sourceLine,
  formatTitle,
  njTitle,
}: {
  row: RegionalPayrollRow
  sourceLine: string
  formatTitle?: (title: string) => string
  njTitle?: boolean
}) {
  const title = formatTitle
    ? formatTitle(row.title)
    : njTitle
      ? formatNjJobTitle(row.title)
      : formatNycJobTitle(row.title)
  const showTotal = row.avgTotalPay ?? row.avgBaseSalary

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{title}</h2>
      <p className="jp-muted">{row.agency}</p>
      <SourceLine>{sourceLine}</SourceLine>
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
          <div className="jp-stat-label">Avg base pay</div>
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
