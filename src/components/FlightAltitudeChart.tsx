'use client'

import {useCallback, useEffect, useRef, useState} from 'react'

import type {FlightSeriesSample} from '@/lib/flight-log'
import {shouldSeekOnPointerMove} from '@/lib/chart-profile-scrub'
import {FLIGHT_PATH_COLOR} from '@/lib/flight-color'
import {formatDurationSeconds} from '@/lib/format-duration'
import {formatFeet} from '@/lib/elevation'
import type {ReplayController} from '@/lib/flyover/replay-controller'
import {useReplayCursor} from './ReplayControls'

type Props = {
  flightId: string
  /** Document duration — chart footer matches the card chip. */
  durationSeconds?: number
  color?: string
  onScrub: (sample: FlightSeriesSample | null) => void
  /** When the parent already fetched series, skip a second request. */
  series?: FlightSeriesSample[] | null
  /** The replay of this flight: its position is drawn as a cursor, and its moment fills the readout. */
  replay?: ReplayController
  compact?: boolean
  /** Desktop sidebar / sheet panel (dark chrome). */
  darkPanel?: boolean
}

const W = 300
const H = 72

function metersToFeet(m: number) {
  return m * 3.28084
}

export function FlightAltitudeChart({
  flightId,
  durationSeconds,
  color = FLIGHT_PATH_COLOR,
  onScrub,
  series,
  replay,
  compact = false,
  darkPanel = false,
}: Props) {
  const replayFrame = useReplayCursor(replay)
  const [fetched, setFetched] = useState<FlightSeriesSample[] | null>(null)
  const [done, setDone] = useState(series !== undefined)
  const samples = series !== undefined ? series : fetched
  const [scrubSample, setScrubSample] = useState<FlightSeriesSample | null>(null)
  const [hoverSample, setHoverSample] = useState<FlightSeriesSample | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const scrubbingRef = useRef(false)

  useEffect(() => {
    if (series !== undefined) return
    let cancelled = false
    fetch(`/api/flight/${encodeURIComponent(flightId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: {series: string | null}) => {
        if (cancelled) return
        const parsed = data.series ? (JSON.parse(data.series) as FlightSeriesSample[]) : []
        setFetched(parsed)
        setDone(true)
      })
      .catch(() => !cancelled && setDone(true))
    return () => {
      cancelled = true
      onScrub(null)
    }
  }, [flightId, onScrub, series])

  const sampleAtClientX = useCallback(
    (clientX: number): FlightSeriesSample | null => {
      if (!samples?.length || !svgRef.current) return null
      const times = samples.map((s) => s.t)
      const tMin = Math.min(...times)
      const tSpan = Math.max(1, Math.max(...times) - tMin)
      const rect = svgRef.current.getBoundingClientRect()
      const x = ((clientX - rect.left) / rect.width) * W
      const targetT = tMin + (x / W) * tSpan
      let best = samples[0]!
      let bestDist = Math.abs(best.t - targetT)
      for (const s of samples) {
        const d = Math.abs(s.t - targetT)
        if (d < bestDist) {
          best = s
          bestDist = d
        }
      }
      return best
    },
    [samples],
  )

  const applyScrub = useCallback(
    (clientX: number) => {
      const best = sampleAtClientX(clientX)
      if (!best) return
      setScrubSample(best)
      setHoverSample(null)
      onScrub(best)
    },
    [onScrub, sampleAtClientX],
  )

  const previewAt = useCallback(
    (clientX: number) => {
      const best = sampleAtClientX(clientX)
      setHoverSample(best)
    },
    [sampleAtClientX],
  )

  const endScrub = useCallback(() => {
    scrubbingRef.current = false
    setScrubSample(null)
    setHoverSample(null)
    onScrub(null)
  }, [onScrub])

  if (!done) {
    return <div className="h-[52px] animate-pulse rounded-lg bg-black/[0.05]" aria-hidden />
  }
  if (!samples?.length) return null

  const times = samples.map((s) => s.t)
  const tMin = Math.min(...times)
  const tSpan = Math.max(1, Math.max(...times) - tMin)
  const heights = samples.map((s) => s.height)
  const chartMinH = 0
  const chartMaxH = Math.max(chartMinH, ...heights)
  const span = Math.max(1, chartMaxH - chartMinH)

  const points = samples.map((s) => {
    const x = ((s.t - tMin) / tSpan) * W
    const y = H - 4 - ((Math.max(chartMinH, s.height) - chartMinH) / span) * (H - 12)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const line = points.join(' ')

  const formatElapsed = (sec: number) => formatDurationSeconds(sec) ?? `${Math.round(sec)}s`
  const footerDuration =
    formatDurationSeconds(durationSeconds ?? tSpan) ?? formatElapsed(tSpan)

  const replayT = replayFrame ? tMin + replayFrame.t : null
  const shown = scrubSample ?? hoverSample ?? (replayT != null ? nearestSample(samples, replayT) : null)
  const cursorT = scrubSample ? scrubSample.t : hoverSample ? hoverSample.t : replayT

  const chartWell = darkPanel ? 'bg-white/[0.08]' : 'bg-black/[0.03]'

  return (
    <div className="flex flex-col gap-3">
      {shown ? (
        <MotionReadout
          sample={shown}
          elapsedSeconds={shown.t - tMin}
          formatDuration={formatElapsed}
          darkPanel={darkPanel}
        />
      ) : null}
      <div
        className={`relative shrink-0 overflow-hidden rounded-md ${chartWell} ${
          compact ? 'min-h-[40px]' : 'min-h-[52px]'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className={`block w-full cursor-crosshair touch-none ${compact ? 'h-10' : 'h-[52px]'}`}
          role="img"
          aria-label="Flight altitude over time"
          onPointerDown={(e) => {
            if (e.button !== 0) return
            scrubbingRef.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            applyScrub(e.clientX)
          }}
          onPointerMove={(e) => {
            if (shouldSeekOnPointerMove(scrubbingRef.current)) {
              applyScrub(e.clientX)
            } else {
              previewAt(e.clientX)
            }
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
            scrubbingRef.current = false
          }}
          onPointerCancel={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId)
            }
            scrubbingRef.current = false
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'touch') return
            setHoverSample(null)
            if (!scrubbingRef.current) return
            endScrub()
          }}
        >
          <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          {cursorT != null ? (
            <line
              x1={((cursorT - tMin) / tSpan) * W}
              x2={((cursorT - tMin) / tSpan) * W}
              y1={0}
              y2={H}
              stroke="#000"
              strokeOpacity={0.15}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
      </div>
      <p
        className={`shrink-0 pb-1 text-[11px] leading-normal tabular-nums ${
          darkPanel ? 'text-white/60' : 'text-black/55'
        }`}
      >
        {formatFeet(metersToFeet(chartMinH))} – {formatFeet(metersToFeet(chartMaxH))} · {footerDuration}
      </p>
    </div>
  )
}

function nearestSample(samples: FlightSeriesSample[], t: number): FlightSeriesSample {
  let best = samples[0]!
  let bestDist = Math.abs(best.t - t)
  for (const s of samples) {
    const d = Math.abs(s.t - t)
    if (d < bestDist) {
      best = s
      bestDist = d
    }
  }
  return best
}

function MotionReadout({
  sample,
  elapsedSeconds,
  formatDuration,
  darkPanel,
}: {
  sample: FlightSeriesSample
  elapsedSeconds: number
  formatDuration: (s: number) => string
  darkPanel: boolean
}) {
  return (
    <div className="flex flex-nowrap gap-1 overflow-hidden">
      <Chip darkPanel={darkPanel} label="Height" value={formatFeet(metersToFeet(sample.height))} />
      <Chip darkPanel={darkPanel} label="Speed" value={`${(sample.speed * 2.237).toFixed(1)} mph`} />
      <Chip darkPanel={darkPanel} label="Battery" value={`${Math.round(sample.battery)}%`} />
      {sample.mode ? <Chip darkPanel={darkPanel} label="Mode" value={sample.mode} /> : null}
      <Chip darkPanel={darkPanel} label="Time" value={formatDuration(elapsedSeconds)} />
    </div>
  )
}

function Chip({label, value, darkPanel}: {label: string; value: string; darkPanel: boolean}) {
  return (
    <span
      className={`min-w-0 shrink-0 truncate rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums last:shrink ${
        darkPanel ? 'bg-white/10 text-white/80' : 'bg-black/[0.06] text-black/70'
      }`}
      title={label}
    >
      {value}
    </span>
  )
}