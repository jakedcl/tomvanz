'use client'

import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import type {BlsWageLadder} from '@/lib/john-pay/types'

type Props = {
  ladder: BlsWageLadder
  salaryMarker?: number | null
}

export function PayRangeBar({ladder, salaryMarker}: Props) {
  const low = ladder.p25 ?? ladder.p10 ?? ladder.median
  const high = ladder.p75 ?? ladder.p90 ?? ladder.median
  const typical = ladder.median
  if (low == null || high == null || typical == null) return null

  const max = Math.max(high, salaryMarker ?? 0, typical, low, 1)
  const leftPct = Math.round((low / max) * 100)
  const midPct = Math.round((typical / max) * 100)
  const rightPct = Math.round((high / max) * 100)
  const markerPct =
    salaryMarker != null && Number.isFinite(salaryMarker)
      ? Math.min(100, Math.max(0, Math.round((salaryMarker / max) * 100)))
      : null

  return (
    <div className="jp-pay-range">
      <div className="jp-pay-range-labels">
        <span>
          Low <strong className="jp-tabular">{formatUsdShort(low)}</strong>
        </span>
        <span className="jp-pay-range-mid">
          Typical <strong className="jp-tabular">{formatUsd(typical)}</strong>
        </span>
        <span>
          High <strong className="jp-tabular">{formatUsdShort(high)}</strong>
        </span>
      </div>
      <div className="jp-pay-range-track" aria-hidden>
        <span className="jp-pay-range-fill" style={{left: `${leftPct}%`, right: `${100 - rightPct}%`}} />
        <span className="jp-pay-range-tick jp-pay-range-tick-low" style={{left: `${leftPct}%`}} />
        <span className="jp-pay-range-tick jp-pay-range-tick-mid" style={{left: `${midPct}%`}} />
        <span className="jp-pay-range-tick jp-pay-range-tick-high" style={{left: `${rightPct}%`}} />
        {markerPct != null ? (
          <span className="jp-pay-range-marker" style={{left: `${markerPct}%`}} title={formatUsd(salaryMarker!)} />
        ) : null}
      </div>
      {ladder.employment != null ? (
        <p className="jp-muted jp-pay-range-jobs">~{ladder.employment.toLocaleString('en-US')} jobs in this area</p>
      ) : null}
    </div>
  )
}