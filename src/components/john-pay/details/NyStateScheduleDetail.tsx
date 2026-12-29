'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {NyStateSalaryScheduleRow} from '@/lib/john-pay/types'

export function NyStateScheduleDetail({row}: {row: NyStateSalaryScheduleRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.title}</h2>
      <p className="jp-muted">{row.bargainingUnit}</p>
      <SourceLine>
        {row.scheduleLabel} · effective {row.effectiveDate} · {row.locationBand} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official schedule
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.step1Pay != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Step 1</div>
            <div className="jp-stat-value">{formatUsd(row.step1Pay)}</div>
          </div>
        ) : null}
        {row.jobRatePay != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Job rate (top step)</div>
            <div className="jp-stat-value">{formatUsd(row.jobRatePay)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
