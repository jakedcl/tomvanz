'use client'

import {sanityImageAlt, urlFor} from '@/lib/sanity/image'
import {formatMapDate} from '@/lib/format-map-date'
import {
  droneRegistry,
  pilotAircraftLabel,
  photoAircraftLabel,
  resolveFlightPilot,
  resolvePhotoPilot,
} from '@/lib/pilot'
import type {StripItem} from '@/lib/map-chip-filters'
import type {MapData, SelectedItem} from '@/lib/sanity/types'

type Props = {
  items: StripItem[]
  totalCount: number
  seeAllLabel?: string
  onOpen: (item: SelectedItem) => void
  onSeeAll: () => void
  hidden?: boolean
  data: MapData
}

function titleOf(item: StripItem): string {
  if (item.kind === 'pin') return item.pin.title?.trim() || 'Photo'
  if (item.kind === 'flight') return item.flight.title?.trim() || 'Flight'
  return item.track.title?.trim() || 'Route'
}

function dateOf(item: StripItem): string | undefined {
  if (item.kind === 'pin') return item.pin.at
  if (item.kind === 'flight') return item.flight.startedAt
  return item.track.startedAt
}

function toSelected(item: StripItem): SelectedItem {
  if (item.kind === 'pin') return {kind: 'pin', id: item.id}
  if (item.kind === 'flight') return {kind: 'flight', id: item.id, fly: true}
  return {kind: 'track', id: item.id, fly: true}
}

const TRACK_BADGE: Record<string, string> = {
  bike: 'Bike ride',
  hike: 'Hike',
  run: 'Run',
  other: 'Route',
}

function typeBadge(item: StripItem): string {
  if (item.kind === 'flight') return 'Flight'
  if (item.kind === 'track') return TRACK_BADGE[item.track.activity] ?? 'Route'
  return item.pin.isDrone ? 'Aerial' : 'Photo'
}

function pilotLine(data: MapData, item: StripItem): string | null {
  const registry = droneRegistry(data.drones)
  if (item.kind === 'flight') {
    const pilot = resolveFlightPilot(item.flight, registry)
    return pilotAircraftLabel(pilot, item.flight.aircraft) ?? null
  }
  if (item.kind === 'pin' && item.pin.isDrone) {
    return photoAircraftLabel(item.pin, data.flights, registry) ?? null
  }
  if (item.kind === 'pin') {
    const pilot = resolvePhotoPilot(item.pin, data.flights, registry)
    return pilot?.trim() || null
  }
  return null
}

export function LatestStrip({items, totalCount, seeAllLabel, onOpen, onSeeAll, hidden, data}: Props) {
  if (hidden || (items.length === 0 && totalCount === 0)) return null

  return (
    <div className="tv-strip pointer-events-none absolute inset-x-0 bottom-[calc(8px+env(safe-area-inset-bottom))] z-20 md:bottom-6">
      <p className="pointer-events-none mb-2 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-white/60 md:px-6">
        Latest
      </p>
      <div
        className="pointer-events-auto flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:px-6 [&::-webkit-scrollbar]:hidden"
        style={{
          maskImage: 'linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent)',
        }}
      >
        {items.map((item) => {
          const cover =
            item.kind === 'pin'
              ? item.pin.photo
              : item.kind === 'flight'
                ? item.cover
                : item.cover
          const thumb = cover?.asset
            ? urlFor(cover).width(320).height(400).fit('crop').url()
            : null
          const meta = formatMapDate(dateOf(item))
          const badge = typeBadge(item)
          const pilot = pilotLine(data, item)
          return (
            <button
              key={`${item.kind}-${item.id}`}
              type="button"
              onClick={() => onOpen(toSelected(item))}
              className="tv-press w-[140px] shrink-0 snap-start overflow-hidden rounded-2xl text-left tv-glass-2 ring-0"
            >
              <div className="relative aspect-[4/5] w-full bg-neutral-900">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumb}
                    alt={cover ? sanityImageAlt(cover, titleOf(item)) : titleOf(item)}
                    className="h-full w-full object-cover"
                  />
                ) : null}
                <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
                  {badge}
                </span>
                <div className="tv-photo-caption pointer-events-none absolute inset-0" />
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-white">{titleOf(item)}</p>
                  {pilot ? <p className="mt-0.5 line-clamp-1 text-[12px] font-medium text-white/80">{pilot}</p> : null}
                  {meta ? <p className="mt-0.5 text-[12px] font-medium text-white/65">{meta}</p> : null}
                </div>
              </div>
            </button>
          )
        })}
        <button
          type="button"
          onClick={onSeeAll}
          className="tv-press flex w-[140px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-2xl tv-glass-2 p-4 text-center"
        >
          <span className="text-[15px] font-semibold text-white">See all</span>
          <span className="text-[22px] font-semibold tabular-nums text-white/75">{seeAllLabel ?? totalCount}</span>
        </button>
      </div>
    </div>
  )
}