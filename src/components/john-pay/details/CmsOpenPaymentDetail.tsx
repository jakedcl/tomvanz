'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {CmsOpenPaymentRow} from '@/lib/john-pay/types'

export function CmsOpenPaymentDetail({row}: {row: CmsOpenPaymentRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      <p className="jp-muted">
        {row.recipientType}
        {row.specialty ? ` · ${row.specialty}` : ''}
        {row.city || row.state ? ` · ${[row.city, row.state].filter(Boolean).join(', ')}` : ''}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          CMS Open Payments
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Total payments (program year {row.programYear})</div>
          <div className="jp-stat-value">{formatUsd(row.totalPayments)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Payment records aggregated</div>
          <div className="jp-stat-value">{row.paymentCount.toLocaleString()}</div>
        </div>
        {row.manufacturerSample ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Sample reporting company</div>
            <div className="jp-stat-value jp-stat-value-sm">{row.manufacturerSample}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
