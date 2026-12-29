'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'

export function FederalMilitaryBasePayDetail({
  row,
  bahCompanion,
}: {
  row: import('@/lib/john-pay/types').FederalMilitaryBasePayRow
  bahCompanion?: {monthly: number; label: string} | null
}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      <p className="jp-muted">{row.subtitle}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          DFAS basic pay chart
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Starting (&lt;2 yr) monthly</div>
          <div className="jp-stat-value">{formatUsd(row.payStartMonthly)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Mid-career monthly</div>
          <div className="jp-stat-value">{formatUsd(row.payMidMonthly)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Top longevity monthly</div>
          <div className="jp-stat-value">{formatUsd(row.payTopMonthly)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Top longevity annual</div>
          <div className="jp-stat-value">{formatUsd(row.payTopAnnual)}</div>
        </div>
      </div>
      {bahCompanion ? (
        <div className="jp-stat-grid" style={{marginTop: '1rem'}}>
          <div className="jp-stat">
            <div className="jp-stat-label">Est. total comp ({bahCompanion.label})</div>
            <div className="jp-stat-value">
              {formatUsd(row.payMidAnnual + bahCompanion.monthly * 12)}
            </div>
            <p className="jp-muted">
              Mid-career taxable base {formatUsd(row.payMidAnnual)}/yr + tax-free BAH{' '}
              {formatUsd(bahCompanion.monthly)}/mo (with dependents)
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
