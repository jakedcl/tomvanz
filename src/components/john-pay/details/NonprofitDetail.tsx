'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import type {NonprofitPayRow} from '@/lib/john-pay/types'

export function NonprofitDetail({row, sourceApi}: {row: NonprofitPayRow; sourceApi: string}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      {row.city && row.state ? <p className="jp-muted">{`${row.city}, ${row.state}`}</p> : null}
      <SourceLine>
        ProPublica Nonprofit Explorer · IRS Form 990 filing FY{row.filingYear ?? '—'} (
        <a href={sourceApi} className="jp-link" target="_blank" rel="noreferrer">
          API
        </a>
        {row.pdfUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={row.pdfUrl} className="jp-link" target="_blank" rel="noreferrer">
              PDF
            </a>
          </>
        ) : null}
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.compnsatncurrofcr != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">{row.officerCompLabel}</div>
            <div className="jp-stat-value">{formatUsd(row.compnsatncurrofcr)}</div>
          </div>
        ) : null}
        {row.totrevenue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total revenue</div>
            <div className="jp-stat-value">{formatUsdShort(row.totrevenue)}</div>
          </div>
        ) : null}
        {row.totfuncexpns != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total expenses</div>
            <div className="jp-stat-value">{formatUsdShort(row.totfuncexpns)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
