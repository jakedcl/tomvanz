'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FederalContractAwardRow} from '@/lib/john-pay/types'

export function FederalContractAwardDetail({row}: {row: FederalContractAwardRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.recipientName}</h2>
      <p className="jp-muted">
        {row.awardingAgency} · Award {row.awardId} · {row.performanceState} · {row.fiscalYear}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          USASpending award
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Obligated amount</div>
          <div className="jp-stat-value">{formatUsd(row.obligatedAmount)}</div>
        </div>
      </div>
    </div>
  )
}
