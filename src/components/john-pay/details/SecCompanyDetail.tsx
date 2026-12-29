'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import type {SecCompanyMetrics} from '@/lib/john-pay/types'

export function SecCompanyDetail({metrics}: {metrics: SecCompanyMetrics}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{metrics.label}</h2>
      <SourceLine>
        {metrics.source}
        {metrics.filingYear ? ` · FY${metrics.filingYear}` : ''}
      </SourceLine>
      <div className="jp-stat-grid">
        {metrics.revPerEmp != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Revenue per employee</div>
            <div className="jp-stat-value">{formatUsd(metrics.revPerEmp)}</div>
          </div>
        ) : null}
        {metrics.profitPerEmp != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Net income per employee</div>
            <div className="jp-stat-value">{formatUsd(metrics.profitPerEmp)}</div>
          </div>
        ) : null}
        {metrics.employees != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Employees reported</div>
            <div className="jp-stat-value">{metrics.employees.toLocaleString()}</div>
          </div>
        ) : null}
        {metrics.revenue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Revenue</div>
            <div className="jp-stat-value">{formatUsdShort(metrics.revenue)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
