'use client'

import {useCallback, useSyncExternalStore} from 'react'
import {formatDurationSeconds} from '@/lib/format-duration'
import {replaySpeedsFor} from '@/lib/flyover/replay-track'
import type {ReplayController} from '@/lib/flyover/replay-controller'
import {useReplayState} from './ReplayControls'

type Props = {
  replay: ReplayController
  onPlay: () => void
  className?: string
  style?: React.CSSProperties
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <rect x="6" y="5" width="4" height="14" rx="1.2" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" />
    </svg>
  )
}

function RecenterIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </svg>
  )
}

export function ReplayBar({replay, onPlay, className = '', style}: Props) {
  const state = useReplayState(replay)
  const subscribe = useCallback((cb: () => void) => replay.subscribeFrames(() => cb()), [replay])
  const getFraction = useCallback(() => {
    const track = replay.getTrack()
    if (!track || track.durationSeconds <= 0) return 0
    const sample = replay.getFrame()
    if (!sample) return 0
    return Math.min(1, Math.max(0, sample.t / track.durationSeconds))
  }, [replay])
  const fraction = useSyncExternalStore(subscribe, getFraction, getFraction)

  if (!state.hasTrack || !state.visible) return null

  const duration = state.durationSeconds
  const current = fraction * duration
  const label = `${formatDurationSeconds(current) ?? '0:00'} / ${formatDurationSeconds(duration) ?? '0:00'}`
  const noun = state.kind === 'flight' ? 'flight' : 'route'
  const showRecenter = state.visible && !state.following && !state.reducedMotion

  return (
    <div
      style={style}
      className={`tv-replay-bar tv-glass-1 pointer-events-auto rounded-2xl px-4 py-3 text-white ${className}`}
      role="group"
      aria-label={`Replay this ${noun}`}
    >
      <div className="mb-2 flex items-center gap-3">
        <span className="shrink-0 text-[13px] font-medium tabular-nums text-white/75">{label}</span>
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
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => (state.playing ? replay.pause() : onPlay())}
          aria-label={state.playing ? 'Pause replay' : `Play ${noun} replay`}
          className="tv-press flex h-11 items-center gap-2 rounded-full bg-white px-4 text-[15px] font-semibold text-[#111]"
        >
          {state.playing ? <PauseIcon /> : <PlayIcon />}
          {state.playing ? 'Pause' : 'Play'}
        </button>
        <div className="flex h-11 items-center rounded-full bg-white/10 p-0.5" role="group" aria-label="Replay speed">
          {replaySpeedsFor(state.kind, state.routeActivity).map((speed) => (
            <button
              key={speed}
              type="button"
              onClick={() => replay.setSpeed(speed)}
              aria-pressed={state.speed === speed}
              className={`tv-press h-10 min-w-12 rounded-full px-2.5 text-[13px] font-semibold ${
                state.speed === speed ? 'bg-white text-[#111]' : 'text-white/75'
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
            className="tv-press flex h-11 items-center gap-2 rounded-full bg-white/10 px-4 text-[13px] font-semibold text-white/90"
          >
            <RecenterIcon />
            Re-center
          </button>
        ) : null}
      </div>
    </div>
  )
}