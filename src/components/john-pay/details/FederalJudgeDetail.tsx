'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FederalJudgeRow} from '@/lib/john-pay/types'

export function FederalJudgeDetail({row}: {row: FederalJudgeRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      {row.subtitle ? <p className="jp-muted">{row.subtitle}</p> : null}
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          AOUSC judicial compensation
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Annual salary</div>
          <div className="jp-stat-value">{formatUsd(row.payAnnual)}</div>
        </div>
      </div>
    </div>
  )
}
