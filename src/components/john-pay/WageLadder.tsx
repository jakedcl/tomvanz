'use client'

import {formatUsd} from '@/components/john-pay/format'
import type {BlsWageLadder} from '@/lib/john-pay/types'

type Props = {
  ladder: BlsWageLadder
  label?: string
}

export function WageLadder({ladder, label}: Props) {
  const rows = [
    {key: 'p90', label: '90th percentile', value: ladder.p90},
    {key: 'p75', label: '75th percentile', value: ladder.p75},
    {key: 'median', label: 'Median', value: ladder.median, accent: true},
    {key: 'p25', label: '25th percentile', value: ladder.p25},
    {key: 'p10', label: '10th percentile', value: ladder.p10},
  ].filter((r) => r.value != null) as {key: string; label: string; value: number; accent?: boolean}[]

  const max = Math.max(...rows.map((r) => r.value), 1)

  return (
    <div className="jp-ladder">
      {label ? <p className="jp-ladder-caption">{label}</p> : null}
      <ul className="jp-ladder-list">
        {rows.map((row) => (
          <li key={row.key} className="jp-ladder-row">
            <span className="jp-ladder-label">{row.label}</span>
            <WageBar value={row.value} max={max} accent={row.accent} />
            <span className="jp-ladder-value">{formatUsd(row.value)}</span>
          </li>
        ))}
      </ul>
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