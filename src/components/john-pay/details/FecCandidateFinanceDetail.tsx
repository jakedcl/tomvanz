'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FecCandidateFinanceRow} from '@/lib/john-pay/types'

export function FecCandidateFinanceDetail({row}: {row: FecCandidateFinanceRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      <p className="jp-muted">
        {row.office}
        {row.state ? ` · ${row.state}` : ''} · {row.party} · cycle {row.cycleYear}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          FEC bulk data
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Total receipts</div>
          <div className="jp-stat-value">{formatUsd(row.receiptsTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Total disbursements</div>
          <div className="jp-stat-value">{formatUsd(row.disbursementsTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Cash on hand (close)</div>
          <div className="jp-stat-value">{formatUsd(row.cashOnHandClose)}</div>
        </div>
        {row.coverageThrough ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Coverage through</div>
            <div className="jp-stat-value">{row.coverageThrough}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
