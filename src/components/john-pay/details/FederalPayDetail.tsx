'use client'

import {
  formatFederalAgencyLabel,
  formatFederalOccupationLabel,
} from '@/components/john-pay/display'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FederalPayRow} from '@/lib/john-pay/types'

export function FederalPayDetail({row, sourceLabel}: {row: FederalPayRow; sourceLabel: string}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{formatFederalOccupationLabel(row.occupation)}</h2>
      <p className="jp-muted">{formatFederalAgencyLabel(row.agency)}</p>
      <SourceLine>{sourceLabel}</SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Avg salary</div>
          <div className="jp-stat-value">{formatUsd(row.avgSalary)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Employees (FedScope)</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
      </div>
    </div>
  )
}
