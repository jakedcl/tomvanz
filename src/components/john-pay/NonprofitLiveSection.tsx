'use client'

import {formatNonprofitName} from '@/lib/john-pay/company-display'
import type {NonprofitSearchResponse} from '@/lib/john-pay/nonprofit-api-types'
import {useEffect, useState} from 'react'

type Props = {
  query: string
  dataset: 'all' | 'nonprofit'
  staticEins: Set<string>
  onOpenEin: (ein: string) => void
}

export function NonprofitLiveSection({query, dataset, staticEins, onOpenEin}: Props) {
  const q = query.trim()
  const enabled = q.length >= 3 && (dataset === 'nonprofit' || dataset === 'all')
  const [data, setData] = useState<NonprofitSearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    const ac = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/john/pay/nonprofits?q=${encodeURIComponent(q)}`, {
          signal: ac.signal,
        })
        const json = (await res.json()) as NonprofitSearchResponse & {error?: string}
        if (!res.ok) {
          setData(null)
          setError(json.error ?? 'Search unavailable')
          return
        }
        setData(json)
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        setError('Search unavailable')
        setData(null)
      } finally {
        setLoading(false)
      }
    }, 320)
    return () => {
      clearTimeout(timer)
      ac.abort()
    }
  }, [q, enabled])

  if (!enabled) return null

  const liveHits =
    data?.results.filter((r) => !staticEins.has(r.ein.replace(/\D/g, ''))) ?? []

  return (
    <section className="jp-live-nonprofits" aria-label="Live IRS 990 charity search">
      <h3 className="jp-live-nonprofits-title">More U.S. charities &amp; nonprofits (live IRS 990 search)</h3>
      {loading ? <p className="jp-muted">Searching ProPublica…</p> : null}
      {error && !loading ? <p className="jp-muted">{error}</p> : null}
      {!loading && !error && liveHits.length === 0 && data ? (
        <p className="jp-muted">No additional matches on ProPublica for this query.</p>
      ) : null}
      {liveHits.length > 0 ? (
        <ul className="jp-result-list jp-result-surface jp-live-nonprofit-list">
          {liveHits.map((hit) => {
            const location =
              hit.city && hit.state ? `${hit.city}, ${hit.state}` : hit.state || hit.city || ''
            const meta = [location, hit.subsection ? `501(c) ${hit.subsection}` : null]
              .filter(Boolean)
              .join(' · ')
            return (
              <li key={hit.ein} className="jp-result-item">
                <button
                  type="button"
                  className="jp-result-row"
                  onClick={() => onOpenEin(hit.ein.replace(/\D/g, ''))}
                >
                  <span className="jp-result-left">
                    <span className="jp-result-title-row">
                      <span className="jp-result-title">{formatNonprofitName(hit.name)}</span>
                      <span className="jp-source-pill jp-source-pill--nonprofit">IRS 990</span>
                    </span>
                    {meta ? <span className="jp-result-meta-line">{meta}</span> : null}
                  </span>
                  <span className="jp-result-chevron" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
    </section>
  )
}