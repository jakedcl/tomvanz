'use client'

import {useCallback, useEffect, useRef, useState} from 'react'
import {shouldSeekOnPointerMove} from '@/lib/chart-profile-scrub'
import {formatFeet, routeElevation, type ElevationProfile, type RouteScrubPoint} from '@/lib/elevation'
import type {ReplayController} from '@/lib/flyover/replay-controller'
import {useReplayCursor} from './ReplayControls'

type Props = {
  coords: [number, number][]
  color: string
  compact?: boolean
  onScrub?: (point: RouteScrubPoint | null) => void
  /** The replay of this route: its position is drawn as a cursor on the profile. */
  replay?: ReplayController
  /** Desktop sidebar / sheet panel (dark chrome). */
  darkPanel?: boolean
}

const W = 300

/** Elevation profile and climb for a route, computed in the browser from terrain tiles. */
export function ElevationChart({coords, color, compact = false, onScrub, replay, darkPanel = false}: Props) {
  const replayFrame = useReplayCursor(replay)
  const H = compact ? 40 : 64
  const [state, setState] = useState<{profile: ElevationProfile | null; done: boolean}>({
    profile: null,
    done: false,
  })
  const [scrubIndex, setScrubIndex] = useState<number | null>(null)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const scrubbingRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    routeElevation(coords)
      .then((profile) => !cancelled && setState({profile, done: true}))
      .catch(() => !cancelled && setState({profile: null, done: true}))
    return () => {
      cancelled = true
    }
  }, [coords])

  useEffect(() => () => onScrub?.(null), [onScrub])

  const indexAtClientX = useCallback(
    (clientX: number): number | null => {
      const profile = state.profile
      if (!profile?.lnglats.length || !svgRef.current) return null
      const total = profile.miles[profile.miles.length - 1] || 1
      const rect = svgRef.current.getBoundingClientRect()
      const x = ((clientX - rect.left) / rect.width) * W
      const targetMiles = (x / W) * total
      let index = 0
      let bestDist = Math.abs(profile.miles[0]! - targetMiles)
      for (let i = 1; i < profile.miles.length; i += 1) {
        const d = Math.abs(profile.miles[i]! - targetMiles)
        if (d < bestDist) {
          index = i
          bestDist = d
        }
      }
      return index
    },
    [state.profile],
  )

  const applyScrub = useCallback(
    (clientX: number) => {
      if (!onScrub) return
      const profile = state.profile
      const index = indexAtClientX(clientX)
      if (index == null || !profile) return
      const total = profile.miles[profile.miles.length - 1] || 1
      setScrubIndex(index)
      setHoverIndex(null)
      const [lng, lat] = profile.lnglats[index]!
      onScrub({
        lng,
        lat,
        miles: profile.miles[index]!,
        feet: profile.feet[index]!,
        fraction: profile.miles[index]! / total,
      })
    },
    [indexAtClientX, onScrub, state.profile],
  )

  const previewAt = useCallback(
    (clientX: number) => {
      setHoverIndex(indexAtClientX(clientX))
    },
    [indexAtClientX],
  )

  if (state.done && !state.profile) return null

  if (!state.profile) {
    return (
      <div
        className={`${compact ? 'h-[58px]' : 'mt-3 h-[88px]'} animate-pulse rounded-lg bg-black/[0.05]`}
        aria-hidden
      />
    )
  }

  const {feet, miles, minFeet, maxFeet, gainFeet, lossFeet} = state.profile
  const span = Math.max(1, maxFeet - minFeet)
  const total = miles[miles.length - 1] || 1
  const points = feet.map((f, i) => {
    const x = (miles[i]! / total) * W
    const y = H - 4 - ((f - minFeet) / span) * (H - 12)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  const line = points.join(' ')
  const area = `0,${H} ${line} ${W},${H}`
  // The pointer wins while it's on the chart; otherwise the cursor shows where the replay is.
  const cursorIndex = scrubIndex ?? hoverIndex
  const scrubX =
    cursorIndex != null
      ? (miles[cursorIndex]! / total) * W
      : replayFrame
        ? replayFrame.fraction * W
        : null

  const chartWell = darkPanel ? 'bg-white/[0.08]' : 'bg-black/[0.03]'

  return (
    <div className={`flex flex-col gap-3 ${compact ? 'pt-0.5' : 'mt-3'}`}>
      <div className={`flex flex-wrap gap-1 ${compact ? 'pb-0' : 'gap-1.5'}`}>
        <Stat compact={compact} darkPanel={darkPanel} label="Climb" value={`↑ ${formatFeet(gainFeet)}`} />
        <Stat compact={compact} darkPanel={darkPanel} label="Descent" value={`↓ ${formatFeet(lossFeet)}`} />
        <Stat compact={compact} darkPanel={darkPanel} label="High point" value={formatFeet(maxFeet)} />
      </div>
      <div className={`relative shrink-0 overflow-hidden rounded-md ${chartWell} ${compact ? 'min-h-10' : 'min-h-16'}`}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className={`block w-full ${compact ? 'h-10' : 'h-16'} ${onScrub ? 'cursor-crosshair touch-none' : ''}`}
        role="img"
        aria-label={`Elevation from ${formatFeet(minFeet)} to ${formatFeet(maxFeet)}`}
        onPointerDown={
          onScrub
            ? (e) => {
                if (e.button !== 0) return
                scrubbingRef.current = true
                e.currentTarget.setPointerCapture(e.pointerId)
                applyScrub(e.clientX)
              }
            : undefined
        }
        onPointerMove={
          onScrub
            ? (e) => {
                if (shouldSeekOnPointerMove(scrubbingRef.current)) applyScrub(e.clientX)
                else previewAt(e.clientX)
              }
            : undefined
        }
        onPointerUp={
          onScrub
            ? (e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
                scrubbingRef.current = false
              }
            : undefined
        }
        onPointerCancel={
          onScrub
            ? (e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId)
                }
                scrubbingRef.current = false
              }
            : undefined
        }
        onPointerLeave={
          onScrub
            ? (e) => {
                if (e.pointerType === 'touch') return
                setHoverIndex(null)
                if (!scrubbingRef.current) return
                scrubbingRef.current = false
                setScrubIndex(null)
                onScrub(null)
              }
            : undefined
        }
      >
        <polygon points={area} fill={color} opacity="0.16" />
        <polyline points={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {scrubX != null ? (
          <line
            x1={scrubX}
            x2={scrubX}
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
      {!compact ? (
        <p className={`shrink-0 pb-1 text-[11px] leading-normal ${darkPanel ? 'text-white/60' : 'text-black/55'}`}>
          Elevation is estimated from terrain data.
        </p>
      ) : (
        <p
          className={`shrink-0 pb-1 text-[11px] leading-normal tabular-nums ${darkPanel ? 'text-white/60' : 'text-black/55'}`}
        >
          {formatFeet(minFeet)} – {formatFeet(maxFeet)}
        </p>
      )}
    </div>
  )
}

function Stat({label, value, compact, darkPanel}: {label: string; value: string; compact?: boolean; darkPanel: boolean}) {
  return (
    <span
      className={`rounded-full font-medium ${
        darkPanel ? 'bg-white/10 text-white/80' : 'bg-black/[0.06] text-black/70'
      } ${compact ? 'px-2 py-0.5 text-[10px]' : 'px-3 py-1 text-[12px]'}`}
      title={label}
    >
      {value}
    </span>
  )
}