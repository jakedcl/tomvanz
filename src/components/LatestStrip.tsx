'use client'

import {useRef, type WheelEvent} from 'react'
import {sanityImageAlt, urlFor} from '@/lib/sanity/image'
import {formatMapDate} from '@/lib/format-map-date'
import {droneColorForPilot, UNASSIGNED_DRONE_COLOR} from '@/lib/flight-color'
import {
  droneRegistry,
  pilotAircraftLabel,
  photoAircraftLabel,
  pinDroneColor,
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

function pilotDotColor(data: MapData, item: StripItem): string {
  const registry = droneRegistry(data.drones)
  if (item.kind === 'flight') {
    const pilot = resolveFlightPilot(item.flight, registry)
    return pilot ? droneColorForPilot(pilot) : UNASSIGNED_DRONE_COLOR
  }
  if (item.kind === 'pin' && item.pin.isDrone) {
    return pinDroneColor(item.pin, data.flights, registry)
  }
  const pilot = item.kind === 'pin' ? resolvePhotoPilot(item.pin, data.flights, registry) : undefined
  return pilot ? droneColorForPilot(pilot) : 'rgba(255,255,255,0.45)'
}

export function LatestStrip({items, totalCount, seeAllLabel, onOpen, onSeeAll, hidden, data}: Props) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)

  if (hidden || (items.length === 0 && totalCount === 0)) return null

  const seeAllText = seeAllLabel ?? String(totalCount)

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current
    if (!el || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
    el.scrollLeft += event.deltaY
    event.preventDefault()
  }

  return (
    <div className="tv-strip pointer-events-none absolute inset-x-0 bottom-[calc(8px+env(safe-area-inset-bottom))] z-20 md:bottom-6">
      <div className="pointer-events-auto mb-2 flex items-center justify-between gap-3 px-4 md:px-6">
        <span className="flex min-h-11 items-center text-[12px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.85)] md:text-[13px]">
          Latest
        </span>
        <button
          type="button"
          onClick={onSeeAll}
          className="tv-glass-1 tv-press min-h-11 rounded-full px-2.5 py-1.5 text-[12px] font-semibold text-white/75 md:px-3 md:py-2 md:text-[13px]"
        >
          See all {seeAllText} ›
        </button>
      </div>
      <div
        ref={scrollerRef}
        onWheel={onWheel}
        className="pointer-events-auto flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] md:scroll-px-6 md:px-6 [&::-webkit-scrollbar]:hidden"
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
          const dot = pilotDotColor(data, item)
          return (
            <button
              key={`${item.kind}-${item.id}`}
              type="button"
              onClick={() => onOpen(toSelected(item))}
              className="tv-strip-card tv-press w-[124px] shrink-0 snap-start overflow-hidden rounded-xl text-left tv-glass-2 ring-0 md:w-[140px] md:rounded-2xl"
            >
              <div className="tv-strip-card-media relative aspect-[4/5] w-full bg-neutral-900">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={thumb}
                    alt={cover ? sanityImageAlt(cover, titleOf(item)) : titleOf(item)}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : null}
                <span className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-black/55 py-1 pl-1.5 pr-2.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{backgroundColor: dot}} aria-hidden />
                  {badge}
                </span>
                <div className="tv-photo-caption pointer-events-none absolute inset-0" />
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <p className="tv-strip-card-title line-clamp-2 text-[15px] font-semibold leading-snug text-white">
                    {titleOf(item)}
                  </p>
                  {pilot ? (
                    <p className="tv-strip-card-meta mt-0.5 line-clamp-1 text-[12px] font-medium text-white/75">
                      {pilot}
                    </p>
                  ) : null}
                  {meta ? (
                    <p className="tv-strip-card-meta mt-0.5 text-[12px] font-medium text-white/75">{meta}</p>
                  ) : null}
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}