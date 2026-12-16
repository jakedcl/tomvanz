'use client'

import {useCallback, useEffect, useState, useSyncExternalStore} from 'react'
import {formatDurationSeconds} from '@/lib/format-duration'
import {replaySpeedsFor} from '@/lib/flyover/replay-track'
import type {ReplayController, ReplayFrame} from '@/lib/flyover/replay-controller'

/** The replay's state, for the controls (it changes when you press something, not every frame). */
export function useReplayState(replay: ReplayController) {
  const subscribe = useCallback((callback: () => void) => replay.subscribeState(callback), [replay])
  const getState = useCallback(() => replay.getState(), [replay])
  return useSyncExternalStore(subscribe, getState, getState)
}

/** Playhead position along the loaded track, 0–1. */
export function useReplayFraction(replay: ReplayController) {
  const subscribe = useCallback((cb: () => void) => replay.subscribeFrames(() => cb()), [replay])
  const getFraction = useCallback(() => {
    const track = replay.getTrack()
    if (!track || track.durationSeconds <= 0) return 0
    const sample = replay.getFrame()
    if (!sample) return 0
    return Math.min(1, Math.max(0, sample.t / track.durationSeconds))
  }, [replay])
  return useSyncExternalStore(subscribe, getFraction, getFraction)
}

/**
 * Where the replay is, for a chart's cursor: null until the marker is on the map. Updated a few times a second
 * while playing (a chart doesn't need every frame) and straight away when you drag along it.
 */
export function useReplayCursor(replay: ReplayController | undefined, fps = 30): ReplayFrame | null {
  const [frame, setFrame] = useState<ReplayFrame | null>(null)
  useEffect(() => {
    if (!replay) return
    let last = 0
    const apply = (next: ReplayFrame | null) => setFrame(next?.visible ? next : null)
    apply(replay.getFrame())
    return replay.subscribeFrames((next) => {
      const now = performance.now()
      if (next.playing && now - last < 1000 / fps) return
      last = now
      apply(next)
    })
  }, [replay, fps])
  return frame
}

export function ReplayPlayIcon({className = 'h-4 w-4'}: {className?: string}) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  )
}

export function ReplayPauseIcon({className = 'h-4 w-4'}: {className?: string}) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <rect x="6" y="5" width="4" height="14" rx="1.2" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" />
    </svg>
  )
}

function RecenterIcon({className = 'h-4 w-4'}: {className?: string}) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </svg>
  )
}

type Props = {
  replay: ReplayController
  /** Starts playing (and turns 3D on first, since the flyover needs the terrain). */
  onPlay: () => void | Promise<void>
  /** Tiles/terrain preload before the first play tick. */
  preparing?: boolean
  /**
   * `panel`: detail sidebar/sheet (dark). `light`: map popup card.
   * `floating`: phone floating bar or desktop overlay (glass wrapper applied separately).
   */
  variant?: 'light' | 'panel' | 'floating'
  /** Tighter layout for the phone bottom sheet body. */
  compact?: boolean
  className?: string
  style?: React.CSSProperties
}

/** Play or pause, the speed, and (when you've moved the camera yourself) a way to put it back on the marker. */
export function ReplayControls({
  replay,
  onPlay,
  preparing = false,
  variant = 'light',
  compact = false,
  className = '',
  style,
}: Props) {
  const state = useReplayState(replay)
  const fraction = useReplayFraction(replay)
  if (!state.hasTrack) return null
  if (variant === 'floating' && !state.visible) return null

  const noun = state.kind === 'flight' ? 'flight' : 'route'
  const showRecenter = state.visible && !state.following && !state.reducedMotion
  const dark = variant === 'panel' || variant === 'floating'
  const duration = state.durationSeconds
  const current = fraction * duration
  const timeLabel = `${formatDurationSeconds(current) ?? '0:00'} / ${formatDurationSeconds(duration) ?? '0:00'}`

  const playSize = compact
    ? 'min-h-10 gap-1 rounded-full px-2.5 text-[12px]'
    : variant === 'floating'
      ? 'min-h-11 items-center gap-1.5 rounded-full px-3 text-[13px] md:gap-2 md:px-4 md:text-[15px]'
      : 'min-h-11 gap-1.5 rounded-full px-3 text-[13px] md:px-4 md:text-[15px]'
  const speedHit = compact
    ? 'min-h-10 min-w-10 px-1.5 text-[11px]'
    : variant === 'floating'
      ? 'min-h-11 min-w-11 rounded-full px-2 text-[12px] font-semibold md:min-h-10 md:min-w-12 md:px-2.5 md:text-[13px]'
      : 'min-h-11 min-w-11 px-2 text-[12px] md:min-h-10 md:min-w-12 md:px-2.5 md:text-[13px]'
  const playLabel = preparing
    ? 'Loading 3D…'
    : variant === 'floating'
      ? state.playing
        ? 'Pause'
        : 'Play'
      : state.playing
        ? 'Pause'
        : 'Replay'
  const playIconClass = variant === 'floating' ? 'h-5 w-5' : 'h-4 w-4'

  const scrubber = dark ? (
      <div className={`flex items-center gap-2 ${compact ? 'mb-1' : 'mb-1.5 md:mb-2 md:gap-3'}`}>
        <span
          className={`shrink-0 font-medium tabular-nums text-white/75 ${compact ? 'text-[11px]' : 'text-[12px] md:text-[13px]'}`}
        >
          {timeLabel}
        </span>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(fraction * 1000)}
          onChange={(event) => replay.seekFraction(Number(event.target.value) / 1000)}
          aria-label="Replay position"
          className="min-w-0 flex-1 accent-white"
        />
      </div>
    ) : null

  const inner = (
    <>
      {scrubber}
      <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
        <button
          type="button"
          disabled={preparing}
          onClick={() => {
            if (preparing) return
            if (state.playing) replay.pause()
            else void onPlay()
          }}
          aria-busy={preparing}
          aria-label={
            preparing ? 'Loading 3D terrain' : state.playing ? 'Pause replay' : `Play ${noun} replay`
          }
          className={`tv-press flex items-center font-semibold ${playSize} ${
            dark ? 'bg-white text-[#111]' : 'bg-black text-white'
          } ${preparing ? 'opacity-80' : ''}`}
        >
          {preparing ? (
            <span
              className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${playIconClass}`}
              aria-hidden
            />
          ) : state.playing ? (
            <ReplayPauseIcon className={playIconClass} />
          ) : (
            <ReplayPlayIcon className={playIconClass} />
          )}
          {playLabel}
        </button>
        <div
          className={`flex items-center rounded-full p-0.5 ${compact ? 'min-h-10' : 'min-h-11 md:min-h-11'} ${dark ? 'bg-white/10' : 'bg-black/[0.06]'}`}
          role="group"
          aria-label="Replay speed"
        >
          {replaySpeedsFor(state.kind, state.routeActivity).map((speed) => (
            <button
              key={speed}
              type="button"
              onClick={() => replay.setSpeed(speed)}
              aria-pressed={state.speed === speed}
              aria-label={`${speed} times speed`}
              className={`tv-press rounded-full font-semibold ${speedHit} ${
                state.speed === speed
                  ? 'bg-white text-[#111]'
                  : dark
                    ? 'text-white/75'
                    : 'text-black/55'
              }`}
            >
              {speed}×
            </button>
          ))}
        </div>
        {showRecenter ? (
          <button
            type="button"
            onClick={() => replay.recenter()}
            aria-label="Re-center the camera on the marker"
            className={`tv-press flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold md:px-3 md:text-[13px] ${
              dark ? 'bg-white/10 text-white/90' : 'bg-black/[0.06] text-black/75'
            } ${variant === 'floating' ? 'md:gap-2 md:px-4 md:text-[13px]' : ''}`}
          >
            <RecenterIcon className={variant === 'floating' ? 'h-5 w-5' : 'h-4 w-4'} />
            Re-center
          </button>
        ) : null}
      </div>
    </>
  )

  if (variant === 'floating') {
    if (!state.hasTrack || !state.visible) return null
    return (
      <div
        style={style}
        className={`tv-replay-bar tv-glass-1 pointer-events-auto rounded-2xl px-3 py-2 text-white max-md:rounded-xl md:px-4 md:py-3 ${className}`}
        role="group"
        aria-label={`Replay this ${noun}`}
      >
        {inner}
      </div>
    )
  }

  return (
    <div
      style={style}
      className={`px-3 pb-2 ${compact ? 'max-md:px-2.5 max-md:pb-1' : 'max-md:px-2.5 max-md:pb-1.5'} ${className}`}
      role="group"
      aria-label={`Replay this ${noun}`}
    >
      {inner}
    </div>
  )
}