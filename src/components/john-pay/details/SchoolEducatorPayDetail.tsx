'use client'

import {
  formatNycAgencyLabel,
  formatNycJobTitle,
} from '@/components/john-pay/display'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {SchoolEducatorPayRow} from '@/lib/john-pay/types'

export function SchoolEducatorPayDetail({row}: {row: SchoolEducatorPayRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{formatNycJobTitle(row.title)}</h2>
      <p className="jp-muted">{formatNycAgencyLabel(row.employer)} · {row.region}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official payroll
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Avg total pay</div>
          <div className="jp-stat-value">{formatUsd(row.avgTotalPay)}</div>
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
        <div className="jp-stat">
          <div className="jp-stat-label">Employees in title</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Payroll year</div>
          <div className="jp-stat-value">{row.programYear}</div>
        </div>
      </div>
    </div>
  )
}
