'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {SecExecPayRow} from '@/lib/john-pay/types'

export function SecExecPayDetail({row}: {row: SecExecPayRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.companyName}</h2>
      <p className="jp-muted">{row.role}</p>
      <SourceLine>
        SEC executive compensation · {row.fiscalYearLabel} (
        <a href={row.edgarUrl} className="jp-link" target="_blank" rel="noreferrer">
          EDGAR filing
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Total compensation</div>
          <div className="jp-stat-value">{formatUsd(row.totalComp)}</div>
        </div>
        {row.fiscalYearEnd ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Fiscal year end</div>
            <div className="jp-stat-value">{row.fiscalYearEnd}</div>
          </div>
        ) : null}
        <div className="jp-stat">
          <div className="jp-stat-label">CIK</div>
          <div className="jp-stat-value">{row.cik}</div>
        </div>
      </div>
    </div>
  )
}
