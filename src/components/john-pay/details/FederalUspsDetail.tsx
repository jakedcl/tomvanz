'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FederalUspsRow} from '@/lib/john-pay/types'

export function FederalUspsDetail({row}: {row: FederalUspsRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      <p className="jp-muted">{row.subtitle}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official pay scale
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Starting step pay</div>
          <div className="jp-stat-value">{formatUsd(row.payStart)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Mid-scale pay</div>
          <div className="jp-stat-value">{formatUsd(row.payMid)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Top step pay</div>
          <div className="jp-stat-value">{formatUsd(row.payTop)}</div>
        </div>
      </div>
      {row.hourlyNotes ? <p className="jp-muted">{row.hourlyNotes}</p> : null}
    </div>
  )
}
