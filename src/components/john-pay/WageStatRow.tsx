'use client'

import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import type {BlsWageLadder} from '@/lib/john-pay/types'

function pickLow(ladder: BlsWageLadder): number | null {
  return ladder.p25 ?? ladder.p10 ?? null
}

function pickHigh(ladder: BlsWageLadder): number | null {
  return ladder.p75 ?? ladder.p90 ?? null
}

function formatWageCell(value: number | null, useShort: boolean): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return useShort ? formatUsdShort(value) : formatUsd(value)
}

type Props = {
  ladder: BlsWageLadder
  /** Typical label under the middle column */
  typicalLabel?: string
  /** e.g. "~121,000 jobs in this area" */
  employmentLine?: string | null
}

export function WageStatRow({ladder, typicalLabel = 'Typical', employmentLine}: Props) {
  const low = pickLow(ladder)
  const typical = ladder.median
  const high = pickHigh(ladder)
  const useShort = (typical ?? 0) >= 100_000

  return (
    <div className="jp-wage-stat-block">
      <div className="jp-wage-stat-row">
        <div className="jp-wage-stat-cell">
          <span className="jp-wage-stat-label">Low</span>
          <span className="jp-wage-stat-value jp-tabular">{formatWageCell(low, useShort)}</span>
        </div>
        <div className="jp-wage-stat-cell jp-wage-stat-cell-typical">
          <span className="jp-wage-stat-label">{typicalLabel}</span>
          <span className="jp-wage-stat-value jp-tabular jp-wage-stat-value-typical">
            {formatWageCell(typical, false)}
          </span>
        </div>
        <div className="jp-wage-stat-cell">
          <span className="jp-wage-stat-label">High</span>
          <span className="jp-wage-stat-value jp-tabular">{formatWageCell(high, useShort)}</span>
        </div>
      </div>
      {employmentLine ? <p className="jp-wage-stat-employment jp-muted">{employmentLine}</p> : null}
    </div>
  )
}

export function employmentLineForLadder(ladder: BlsWageLadder, areaLabel: string): string | null {
  const n = ladder.employment
  if (n == null || !Number.isFinite(n) || n <= 0) return null
  const rounded =
    n >= 10_000 ? `~${Math.round(n / 1000).toLocaleString('en-US')},000` : n.toLocaleString('en-US')
  return `${rounded} jobs in ${areaLabel}`
}