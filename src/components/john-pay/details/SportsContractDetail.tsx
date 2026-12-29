'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {SportsContractRow} from '@/lib/john-pay/types'

export function SportsContractDetail({row}: {row: SportsContractRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.playerName}</h2>
      <p className="jp-muted">
        {row.league} · {row.team}
        {row.position ? ` · ${row.position}` : ''}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          dataset
        </a>
        {row.detailUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={row.detailUrl} className="jp-link" target="_blank" rel="noreferrer">
              player page
            </a>
          </>
        ) : null}
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Annual salary / APY</div>
          <div className="jp-stat-value">{formatUsd(row.annualSalary)}</div>
        </div>
        {row.totalValue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total contract value</div>
            <div className="jp-stat-value">{formatUsd(row.totalValue)}</div>
          </div>
        ) : null}
        {row.guaranteed != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Guaranteed</div>
            <div className="jp-stat-value">{formatUsd(row.guaranteed)}</div>
          </div>
        ) : null}
        {row.yearSigned != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Year signed</div>
            <div className="jp-stat-value">{row.yearSigned}</div>
          </div>
        ) : null}
        {row.contractYears != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Contract length</div>
            <div className="jp-stat-value">
              {row.contractYears} {row.contractYears === 1 ? 'year' : 'years'}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
