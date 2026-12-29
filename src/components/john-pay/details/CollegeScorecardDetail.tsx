'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {CollegeScorecardRow} from '@/lib/john-pay/types'

export function CollegeScorecardDetail({row}: {row: CollegeScorecardRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      <p className="jp-muted">
        {row.city}, {row.state}
        {row.enrollment ? ` · ${row.enrollment.toLocaleString()} undergraduates` : ''}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          College Scorecard data
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.medianEarnings10yr != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Median earnings 10 years after entry</div>
            <div className="jp-stat-value">{formatUsd(row.medianEarnings10yr)}</div>
          </div>
        ) : null}
        {row.tuitionSticker != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">In-state / sticker tuition</div>
            <div className="jp-stat-value">{formatUsd(row.tuitionSticker)}</div>
          </div>
        ) : null}
        {row.netPrice != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Average net price</div>
            <div className="jp-stat-value">{formatUsd(row.netPrice)}</div>
          </div>
        ) : null}
        {row.medianDebt != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Median debt at completion</div>
            <div className="jp-stat-value">{formatUsd(row.medianDebt)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
