'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {UnionScaleRow} from '@/lib/john-pay/types'

export function UnionScaleDetail({row}: {row: UnionScaleRow}) {
  const hourly = row.hourlyTotal ?? row.hourlyBase
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.title}</h2>
      <p className="jp-muted">{row.union}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official source
        </a>
        )
      </SourceLine>
      {row.notes ? <p className="jp-muted jp-panel-note">{row.notes}</p> : null}
      <div className="jp-stat-grid">
        {hourly != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Hourly base / total</div>
            <div className="jp-stat-value">{formatUsd(hourly)}</div>
          </div>
        ) : null}
        {row.annualPay != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Annualized</div>
            <div className="jp-stat-value">{formatUsd(row.annualPay)}</div>
          </div>
        ) : null}
        {row.totalPackageAnnual != null && row.totalPackageAnnual !== row.annualPay ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total package (annual)</div>
            <div className="jp-stat-value">{formatUsd(row.totalPackageAnnual)}</div>
          </div>
        ) : null}
        {row.stepLabel ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Step</div>
            <div className="jp-stat-value">{row.stepLabel}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
