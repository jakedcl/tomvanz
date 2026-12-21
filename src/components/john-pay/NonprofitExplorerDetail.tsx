'use client'

import {formatNonprofitName} from '@/lib/john-pay/company-display'
import {formatUsdShort} from '@/components/john-pay/format'
import {SourceLine} from '@/components/john-pay/SourceLine'
import type {NonprofitOrgDetail} from '@/lib/john-pay/nonprofit-api-types'
import {useEffect, useState} from 'react'

export function NonprofitExplorerDetail({ein}: {ein: string}) {
  const [detail, setDetail] = useState<NonprofitOrgDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ac = new AbortController()
    fetch(`/api/john/pay/nonprofits/${encodeURIComponent(ein)}`, {signal: ac.signal})
      .then(async (res) => {
        const json = (await res.json()) as NonprofitOrgDetail & {error?: string}
        if (!res.ok) throw new Error(json.error ?? 'Not found')
        setDetail(json)
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return
        setError(err instanceof Error ? err.message : 'Failed to load')
        setDetail(null)
      })
      .finally(() => setLoading(false))
    return () => ac.abort()
  }, [ein])

  if (loading) return <p className="jp-panel jp-muted">Loading IRS Form 990 data…</p>
  if (error || !detail) {
    return <p className="jp-panel jp-muted">{error ?? 'Nonprofit not found.'}</p>
  }

  const name = formatNonprofitName(detail.name)
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{name}</h2>
      {detail.city && detail.state ? (
        <p className="jp-muted">{`${detail.city}, ${detail.state}`}</p>
      ) : null}
      <SourceLine>
        ProPublica Nonprofit Explorer · IRS Form 990 FY{detail.filingYear ?? '—'} (
        <a href={detail.profileUrl} className="jp-link" target="_blank" rel="noreferrer">
          990 profile
        </a>
        {detail.pdfUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={detail.pdfUrl} className="jp-link" target="_blank" rel="noreferrer">
              PDF
            </a>
          </>
        ) : null}
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {detail.compnsatncurrofcr != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">{detail.officerCompLabel}</div>
            <div className="jp-stat-value">{formatUsdShort(detail.compnsatncurrofcr)}</div>
          </div>
        ) : null}
        {detail.othrsalwages != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Other salaries &amp; wages (990)</div>
            <div className="jp-stat-value">{formatUsdShort(detail.othrsalwages)}</div>
          </div>
        ) : null}
        {detail.totrevenue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total revenue</div>
            <div className="jp-stat-value">{formatUsdShort(detail.totrevenue)}</div>
          </div>
        ) : null}
        {detail.totfuncexpns != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total expenses</div>
            <div className="jp-stat-value">{formatUsdShort(detail.totfuncexpns)}</div>
          </div>
        ) : null}
        {detail.totassetsend != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total assets</div>
            <div className="jp-stat-value">{formatUsdShort(detail.totassetsend)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}