'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {NycCityContractRow} from '@/lib/john-pay/types'

export function NycCityContractDetail({row}: {row: NycCityContractRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.vendor}</h2>
      <p className="jp-muted">
        {row.agency} · FY{row.fiscalYear} · {row.contractId}
      </p>
      {row.purpose ? <p className="jp-muted">{row.purpose}</p> : null}
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          Checkbook NYC API
        </a>
        {row.detailUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={row.detailUrl} className="jp-link" target="_blank" rel="noreferrer">
              contract lookup
            </a>
          </>
        ) : null}
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Current contract value</div>
          <div className="jp-stat-value">{formatUsd(row.contractValue)}</div>
        </div>
      </div>
    </div>
  )
}
