'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {HealthcareOewsRow} from '@/lib/john-pay/types'

export function HealthcareOewsDetail({row}: {row: HealthcareOewsRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.title}</h2>
      <p className="jp-muted">SOC {row.soc} · BLS OEWS {row.programYear}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official source
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.nycMedian != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">NY metro median annual wage</div>
            <div className="jp-stat-value">{formatUsd(row.nycMedian)}</div>
          </div>
        ) : null}
        {row.usMedian != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">U.S. median annual wage</div>
            <div className="jp-stat-value">{formatUsd(row.usMedian)}</div>
          </div>
        ) : null}
        {row.nycEmployment != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">NY metro employment</div>
            <div className="jp-stat-value">{row.nycEmployment.toLocaleString()}</div>
          </div>
        ) : null}
        {row.usEmployment != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">U.S. employment</div>
            <div className="jp-stat-value">{row.usEmployment.toLocaleString()}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
