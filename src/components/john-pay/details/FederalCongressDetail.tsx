'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FederalCongressRow} from '@/lib/john-pay/types'

export function FederalCongressDetail({row}: {row: FederalCongressRow}) {
  const annual = row.payAnnual ?? row.payAnnualizedQtr
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      {row.subtitle ? <p className="jp-muted">{row.subtitle}</p> : null}
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official source
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {annual != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">
              {row.payAnnualizedQtr != null && !row.payAnnual ? 'Annualized (Q3 2026 × 4)' : 'Annual pay'}
            </div>
            <div className="jp-stat-value">{formatUsd(annual)}</div>
          </div>
        ) : null}
        {row.payQuarterly != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Typical Q3 2026 disbursement</div>
            <div className="jp-stat-value">{formatUsd(row.payQuarterly)}</div>
          </div>
        ) : null}
        {row.headcount != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Headcount</div>
            <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
          </div>
        ) : null}
        {row.disbursementCount != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Q3 disbursements in sample</div>
            <div className="jp-stat-value">{row.disbursementCount.toLocaleString()}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
