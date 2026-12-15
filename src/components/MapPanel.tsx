'use client'

import type {ComponentProps, ReactNode} from 'react'
import {InfoCard} from './InfoCard'
import type {ReplayController} from '@/lib/flyover/replay-controller'
import type {MapData, SelectedItem} from '@/lib/sanity/types'
import {useReplayState} from './ReplayControls'

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

type InfoCardProps = ComponentProps<typeof InfoCard>

/**
 * The selected photo, route or flight, shown in the sidebar or the sheet: a back control, then its details
 * (title, date, stats, elevation or altitude chart, Replay). Escape does the same as Back (InfoCard handles it).
 */
/** Desktop sidebar list (See all from Latest strip). */
export function DesktopListPanel({onClose, children}: {onClose: () => void; children: ReactNode}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col text-white">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <p className="text-[15px] font-semibold text-white/90">On the map</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close list"
          className="tv-press flex h-11 items-center gap-1 rounded-full pl-2.5 pr-4 text-[15px] font-semibold text-white/90 hover:bg-white/10"
        >
          <BackIcon />
          Close
        </button>
      </div>
      <div data-sheet-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {children}
      </div>
    </div>
  )
}

export function DetailsPanel({
  onBack,
  sheetBody,
  ...card
}: Omit<InfoCardProps, 'onClose' | 'variant'> & {onBack: () => void; sheetBody?: boolean}) {
  return (
    <div className={`flex min-h-0 flex-col text-white ${sheetBody ? 'shrink-0' : 'flex-1'}`}>
      {!sheetBody ? (
        <div className="flex shrink-0 items-center border-b border-white/10 px-2 py-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to map"
            className="tv-press flex h-11 items-center gap-1 rounded-full pl-2.5 pr-4 text-[15px] font-semibold text-white/90 hover:bg-white/10"
          >
            <BackIcon />
            Close
          </button>
        </div>
      ) : null}
      <div
        data-sheet-scroll
        className={
          sheetBody
            ? 'overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]'
            : 'min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]'
        }
      >
        <InfoCard {...card} onClose={onBack} variant="panel" hideHeader={sheetBody} />
      </div>
    </div>
  )
}

/** Phone sheet peek: kicker, title, one-line summary, Replay. */
export function SheetPeekHeader({
  data,
  selected,
  replay,
  onPlay,
  onBack,
  hideReplayControl,
}: {
  data: MapData
  selected: SelectedItem
  replay: ReplayController
  onPlay: () => void
  onBack: () => void
  /** Peek uses the floating ReplayBar for play/pause instead. */
  hideReplayControl?: boolean
}) {
  const state = useReplayState(replay)
  const flight = selected.kind === 'flight' ? data.flights.find((f) => f._id === selected.id) : undefined
  const track = selected.kind === 'track' ? data.tracks.find((t) => t._id === selected.id) : undefined
  const pin = selected.kind === 'pin' ? data.pins.find((p) => p._id === selected.id) : undefined
  const title =
    flight?.title?.trim() || track?.title?.trim() || pin?.title?.trim() || 'Details'
  const kicker =
    selected.kind === 'flight' ? 'Flight' : selected.kind === 'track' ? 'Route' : pin?.isDrone ? 'Aerial' : 'Photo'
  const summaryRaw =
    flight?.place?.trim() ||
    (track?.activity ? String(track.activity) : '') ||
    pin?.note?.slice(0, 80) ||
    ''
  const summary =
    summaryRaw && summaryRaw.trim().toLowerCase() !== title.trim().toLowerCase() ? summaryRaw : ''
  const canReplay = selected.kind !== 'pin' && state.hasTrack

  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Close details"
          className="tv-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/90 hover:bg-white/10 md:h-11 md:w-11"
        >
          <BackIcon />
        </button>
        <div className="min-w-0 pt-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-white/75 md:text-[11px]">{kicker}</p>
          <h2 className="truncate text-[16px] font-semibold leading-5 tracking-tight md:text-[20px] md:leading-6">
            {title}
          </h2>
          {summary ? <p className="truncate text-[12px] text-white/75 md:text-[14px]">{summary}</p> : null}
        </div>
      </div>
      {canReplay && !hideReplayControl ? (
        <button
          type="button"
          onClick={() => (state.playing ? replay.pause() : onPlay())}
          className="tv-press flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-white px-3 text-[13px] font-semibold text-[#111] md:px-4 md:py-2.5 md:text-[15px]"
        >
          {state.playing ? 'Pause' : 'Replay'}
        </button>
      ) : null}
    </div>
  )
}
