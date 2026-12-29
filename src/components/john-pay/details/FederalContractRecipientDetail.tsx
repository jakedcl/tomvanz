'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FederalContractRecipientRow} from '@/lib/john-pay/types'

export function FederalContractRecipientDetail({row}: {row: FederalContractRecipientRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.recipientName}</h2>
      <p className="jp-muted">
        Federal contractor obligated total · {row.performanceState} · {row.fiscalYear}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          USASpending recipient
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Obligated total</div>
          <div className="jp-stat-value">{formatUsd(row.obligatedAmount)}</div>
        </div>
      </div>
    </div>
  )
}
