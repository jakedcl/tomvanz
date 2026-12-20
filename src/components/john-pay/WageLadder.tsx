'use client'

import {formatUsd} from '@/components/john-pay/format'
import type {BlsWageLadder} from '@/lib/john-pay/types'

type Props = {
  ladder: BlsWageLadder
  label?: string
  salaryMarker?: number | null
}

export function ladderHasData(ladder: BlsWageLadder | null | undefined): boolean {
  if (!ladder) return false
  return [ladder.p10, ladder.p25, ladder.median, ladder.p75, ladder.p90].some((v) => v != null)
}

export function WageLadder({ladder, label, salaryMarker}: Props) {
  const rows = [
    {key: 'p90', label: '90th percentile', value: ladder.p90},
    {key: 'p75', label: '75th percentile', value: ladder.p75},
    {key: 'median', label: 'Median', value: ladder.median, accent: true},
    {key: 'p25', label: '25th percentile', value: ladder.p25},
    {key: 'p10', label: '10th percentile', value: ladder.p10},
  ].filter((r) => r.value != null) as {key: string; label: string; value: number; accent?: boolean}[]

  const max = Math.max(...rows.map((r) => r.value), salaryMarker ?? 0, 1)
  const markerPct =
    salaryMarker != null && Number.isFinite(salaryMarker)
      ? Math.min(100, Math.max(0, Math.round((salaryMarker / max) * 100)))
      : null

  return (
    <div className="jp-ladder">
      {label ? <p className="jp-ladder-caption">{label}</p> : null}
      <ul className="jp-ladder-list">
        {rows.map((row) => (
          <li key={row.key} className="jp-ladder-row">
            <span className="jp-ladder-label">{row.label}</span>
            <span className="jp-bar-track-wrap">
              <WageBar value={row.value} max={max} accent={row.accent} />
              {markerPct != null ? (
                <span className="jp-salary-marker" style={{left: `${markerPct}%`}} title={formatUsd(salaryMarker!)} />
              ) : null}
            </span>
            <span className="jp-ladder-value">{formatUsd(row.value)}</span>
          </li>
        ))}
      </ul>
      {salaryMarker != null ? (
        <p className="jp-muted jp-marker-hint">Your check: {formatUsd(salaryMarker)}</p>
      ) : null}
      {ladder.employment != null ? (
        <p className="jp-muted jp-employment">
          About {ladder.employment.toLocaleString('en-US')} jobs in this area (BLS OEWS employment estimate).
        </p>
      ) : null}
    </div>
  )
}

function WageBar({value, max, accent}: {value: number; max: number; accent?: boolean}) {
  const pct = Math.max(4, Math.round((value / max) * 100))
  return (
    <span className="jp-bar-track" aria-hidden>
      <span className={accent ? 'jp-bar-fill jp-bar-fill-accent' : 'jp-bar-fill'} style={{width: `${pct}%`}} />
    </span>
  )
}