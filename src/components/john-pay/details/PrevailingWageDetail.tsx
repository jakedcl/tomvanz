'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {PrevailingWageRow} from '@/lib/john-pay/types'

export function PrevailingWageDetail({
  row,
  sourceUrl,
}: {
  row: PrevailingWageRow
  sourceUrl: string
}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.trade}</h2>
      <p className="jp-muted">{row.scheduleLabel}</p>
      <SourceLine>
        NYC Comptroller prevailing wage schedule · {row.effectiveLabel} (
        <a href={row.sourceUrl ?? sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official PDF
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Hourly base wage</div>
          <div className="jp-stat-value">{formatUsd(row.hourlyBase)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Hourly supplemental benefits</div>
          <div className="jp-stat-value">{formatUsd(row.hourlySupplement)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Total hourly package</div>
          <div className="jp-stat-value">{formatUsd(row.hourlyTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Annualized (2,080 hr FTE)</div>
          <div className="jp-stat-value">{formatUsd(row.annualFte2080)}</div>
        </div>
      </div>
    </div>
  )
}
