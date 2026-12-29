'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {NycCampaignFinanceRow} from '@/lib/john-pay/types'

export function NycCampaignFinanceDetail({row}: {row: NycCampaignFinanceRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.candidateName}</h2>
      <p className="jp-muted">
        {row.office} · {row.electionCycle} election cycle
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          NYC Open Data
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Net contributions</div>
          <div className="jp-stat-value">{formatUsd(row.contributionsNet)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Public matching / funds received</div>
          <div className="jp-stat-value">{formatUsd(row.publicFundsReceived)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Matching funds (reported)</div>
          <div className="jp-stat-value">{formatUsd(row.matchingFunds)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Net spending</div>
          <div className="jp-stat-value">{formatUsd(row.spendingNet)}</div>
        </div>
      </div>
    </div>
  )
}
