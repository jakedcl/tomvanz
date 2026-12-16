'use client'

import {useCallback, useEffect, useRef, useState, type RefObject, type WheelEvent} from 'react'
import {CloseIcon} from './CloseIcon'
import {sanityImageAlt, stripLandscapeThumbUrl, stripPortraitThumbUrl} from '@/lib/sanity/image'
import {formatMapDate} from '@/lib/format-map-date'
import {droneColorForPilot, FLIGHT_PATH_COLOR, UNASSIGNED_DRONE_COLOR} from '@/lib/flight-color'
import {
  droneRegistry,
  flightDroneColor,
  pilotAircraftLabel,
  photoAircraftLabel,
  pinDroneColor,
  resolveFlightPilot,
  resolvePhotoPilot,
} from '@/lib/pilot'
import {footRouteDashed, trackColor} from '@/lib/track-color'
import type {StripItem} from '@/lib/map-chip-filters'
import type {BunchMember} from '@/lib/map-bunch'
import type {MapData, SelectedItem} from '@/lib/sanity/types'

const TRACK_BADGE: Record<string, string> = {
  bike: 'Bike ride',
  hike: 'Hike',
  run: 'Run',
  other: 'Route',
}

type CardLayout = 'portrait' | 'landscape'

type StripCardContent = {
  layout: CardLayout
  title: string
  thumbUrl?: string | null
  thumbAlt: string
  badge?: {label: string; dotColor: string}
  captionPrimary?: string
  captionSecondary?: string
  metaLine?: string
  routeArt?: {color: string; dashed: boolean}
  active?: boolean
}

function RouteArt({color, dashed}: {color: string; dashed: boolean}) {
  return (
    <div className="absolute inset-0" style={{background: `linear-gradient(160deg, ${color} 0%, #1a1a1a 78%)`}}>
      <svg viewBox="0 0 220 150" className="h-full w-full opacity-35" aria-hidden>
        <path
          d="M14 108 C48 38, 86 122, 118 58 S176 28, 206 72"
          fill="none"
          stroke="white"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={dashed ? '10 8' : undefined}
        />
      </svg>
    </div>
  )
}

function StripCard({
  content,
  onOpen,
  ariaLabel,
}: {
  content: StripCardContent
  onOpen: () => void
  ariaLabel: string
}) {
  const {layout, active = true} = content
  if (layout === 'portrait') {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={ariaLabel}
        data-strip-card
        className="tv-strip-card tv-press min-h-11 w-[90px] shrink-0 snap-start overflow-hidden rounded-lg text-left tv-glass-2 ring-0 md:w-[104px] md:rounded-xl"
      >
        <div className="tv-strip-card-media relative aspect-[4/5] w-full bg-neutral-900">
          {content.thumbUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={content.thumbUrl}
              alt={content.thumbAlt}
              className="h-full w-full object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : content.routeArt ? (
            <RouteArt color={content.routeArt.color} dashed={content.routeArt.dashed} />
          ) : null}
          {content.badge ? (
            <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full bg-black/55 py-0.5 pl-1 pr-2 text-[10px] font-semibold text-white backdrop-blur-sm md:left-2 md:top-2 md:gap-1.5 md:py-0.5 md:pl-1.5 md:pr-2 md:text-[10px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full md:h-2 md:w-2" style={{backgroundColor: content.badge.dotColor}} aria-hidden />
              {content.badge.label}
            </span>
          ) : null}
          <div className="tv-photo-caption pointer-events-none absolute inset-0" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-1.5 pb-1.5 pt-5 md:px-2 md:pb-2 md:pt-6">
            <p className="tv-strip-card-title line-clamp-2 text-[12px] font-semibold leading-[1.15] text-white md:text-[13px]">
              {content.title}
            </p>
            {content.metaLine ? (
              <p className="tv-strip-card-meta mt-0.5 line-clamp-1 text-[10px] font-medium leading-tight text-white/82">
                {content.metaLine}
              </p>
            ) : null}
            {content.captionSecondary ? (
              <p className="tv-strip-card-date mt-0.5 line-clamp-1 text-[10px] font-medium leading-tight text-white/72 tabular-nums">
                {content.captionSecondary}
              </p>
            ) : null}
          </div>
        </div>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={ariaLabel}
      className={`relative h-[150px] w-[220px] shrink-0 snap-center overflow-hidden rounded-2xl bg-neutral-800 text-left shadow-[0_10px_30px_rgba(0,0,0,0.35)] ring-1 ring-white/20 transition-transform duration-200 active:scale-[0.98] ${
        active ? 'scale-100' : 'scale-[0.93] opacity-90'
      }`}
    >
      {content.thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={content.thumbUrl}
          alt={content.thumbAlt}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : content.routeArt ? (
        <RouteArt color={content.routeArt.color} dashed={content.routeArt.dashed} />
      ) : null}
      {content.captionPrimary || content.captionSecondary ? (
        <>
          <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-3 text-white">
            {content.captionPrimary ? (
              <p className="truncate text-[15px] font-bold leading-tight tracking-tight [text-shadow:0_1px_8px_rgba(0,0,0,0.4)]">
                {content.captionPrimary}
              </p>
            ) : null}
            {content.captionSecondary ? (
              <p className="mt-0.5 text-[11px] text-white/75">{content.captionSecondary}</p>
            ) : null}
          </div>
        </>
      ) : null}
    </button>
  )
}

function typeBadge(item: StripItem): string {
  if (item.kind === 'flight') return 'Flight'
  if (item.kind === 'track') return TRACK_BADGE[item.track.activity] ?? 'Route'
  return item.pin.isDrone ? 'Aerial' : 'Photo'
}

/** Pilot + aircraft, shortened for narrow strip cards (keeps model readable). */
function stripPilotLine(data: MapData, item: StripItem): string | null {
  const line = pilotLine(data, item)
  if (!line) return null
  return line.replace(/\bDJI\s+/gi, '')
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
  if (item.kind === 'track') {
    return trackColor(item.track.activity ?? 'other')
  }
  if (item.kind === 'pin' && item.pin.isDrone) {
    return pinDroneColor(item.pin, data.flights, registry)
  }
  const pilot = item.kind === 'pin' ? resolvePhotoPilot(item.pin, data.flights, registry) : undefined
  return pilot ? droneColorForPilot(pilot) : 'rgba(255,255,255,0.45)'
}

function titleOfStripItem(item: StripItem): string {
  if (item.kind === 'pin') return item.pin.title?.trim() || 'Photo'
  if (item.kind === 'flight') return item.flight.title?.trim() || 'Flight'
  return item.track.title?.trim() || 'Route'
}

function dateOfStripItem(item: StripItem): string | undefined {
  if (item.kind === 'pin') return item.pin.at
  if (item.kind === 'flight') return item.flight.startedAt
  return item.track.startedAt
}

function stripItemToCard(data: MapData, item: StripItem): StripCardContent {
  const cover =
    item.kind === 'pin' ? item.pin.photo : item.kind === 'flight' ? item.cover : item.cover
  const thumbUrl = cover?.asset ? stripPortraitThumbUrl(cover) : null
  const date = formatMapDate(dateOfStripItem(item))
  const registry = droneRegistry(data.drones)
  let routeArt: StripCardContent['routeArt']
  if (!thumbUrl) {
    if (item.kind === 'track') {
      routeArt = {
        color: trackColor(item.track.activity ?? 'other'),
        dashed: footRouteDashed(item.track.activity ?? 'other'),
      }
    } else if (item.kind === 'flight') {
      routeArt = {color: flightDroneColor(item.flight, registry), dashed: false}
    }
  }
  return {
    layout: 'portrait',
    title: titleOfStripItem(item),
    thumbUrl,
    thumbAlt: cover ? sanityImageAlt(cover, titleOfStripItem(item)) : titleOfStripItem(item),
    badge: {label: typeBadge(item), dotColor: pilotDotColor(data, item)},
    routeArt,
    metaLine: stripPilotLine(data, item) ?? undefined,
    captionSecondary: date ?? undefined,
  }
}

function memberTitle(data: MapData, member: BunchMember): string {
  if (member.kind === 'pin') {
    const pin = data.pins.find((p) => p._id === member.id)
    return pin?.title?.trim() || formatMapDate(pin?.at ?? undefined) || 'Photo'
  }
  if (member.kind === 'track') {
    const track = data.tracks.find((t) => t._id === member.id)
    return track?.title?.trim() || 'Route'
  }
  const flight = data.flights.find((f) => f._id === member.id)
  return flight?.title?.trim() || 'Flight'
}

function memberToCard(data: MapData, member: BunchMember): StripCardContent | null {
  const title = memberTitle(data, member)
  if (member.kind === 'pin') {
    const pin = data.pins.find((p) => p._id === member.id)
    if (!pin) return null
    const date = formatMapDate(pin.at ?? undefined)
    const caption = pin.title?.trim() || date || 'Photo'
    const thumbUrl = pin.photo?.asset ? stripLandscapeThumbUrl(pin.photo) : null
    return {
      layout: 'landscape',
      title,
      thumbUrl,
      thumbAlt: pin.photo ? sanityImageAlt(pin.photo, title) : title,
      captionPrimary: caption,
      captionSecondary: pin.title?.trim() ? date ?? undefined : undefined,
    }
  }
  if (member.kind === 'track') {
    const track = data.tracks.find((t) => t._id === member.id)
    const color = trackColor(track?.activity ?? 'other')
    return {
      layout: 'landscape',
      title,
      routeArt: {color, dashed: footRouteDashed(track?.activity ?? 'other')},
      thumbAlt: title,
      captionPrimary: title,
      captionSecondary: formatMapDate(track?.startedAt ?? undefined) ?? undefined,
    }
  }
  const flight = data.flights.find((f) => f._id === member.id)
  const color = flight ? flightDroneColor(flight, droneRegistry(data.drones)) : FLIGHT_PATH_COLOR
  return {
    layout: 'landscape',
    title,
    routeArt: {color, dashed: false},
    thumbAlt: title,
    captionPrimary: title,
    captionSecondary: formatMapDate(flight?.startedAt) ?? undefined,
  }
}

function toSelected(item: StripItem): SelectedItem {
  if (item.kind === 'pin') return {kind: 'pin', id: item.id}
  if (item.kind === 'flight') return {kind: 'flight', id: item.id, fly: true}
  return {kind: 'track', id: item.id, fly: true}
}

type ViewportProps = {
  mode: 'viewport'
  items: StripItem[]
  data: MapData
  onOpen: (item: SelectedItem) => void
  hidden?: boolean
  /** Filters match items elsewhere, but none intersect the current map view. */
  emptyInView?: boolean
}

type PileProps = {
  mode: 'pile'
  data: MapData
  members: BunchMember[]
  index: number
  onIndexChange: (index: number) => void
  onOpen: (member: BunchMember) => void
  onClose: () => void
  bottomOffset?: number
}

export type MapStripProps = ViewportProps | PileProps

const STRIP_OVERSCAN = 4

function useStripWindow(count: number, scrollerRef: RefObject<HTMLDivElement | null>) {
  const [range, setRange] = useState(() => ({
    start: 0,
    end: Math.min(count, 24),
    stride: 98,
  }))

  const update = useCallback(() => {
    const el = scrollerRef.current
    if (!el || count === 0) return
    const card = el.querySelector<HTMLElement>('[data-strip-card]')
    const cardW = card?.offsetWidth ?? (window.matchMedia('(min-width: 768px)').matches ? 104 : 90)
    const gap = window.matchMedia('(min-width: 768px)').matches ? 8 : 6
    const stride = cardW + gap
    const start = Math.max(0, Math.floor(el.scrollLeft / stride) - STRIP_OVERSCAN)
    const slots = Math.ceil(el.clientWidth / stride) + STRIP_OVERSCAN * 2
    const end = Math.min(count, start + slots)
    setRange({start, end, stride})
  }, [count, scrollerRef])

  useEffect(() => {
    update()
    const el = scrollerRef.current
    if (!el) return
    el.addEventListener('scroll', update, {passive: true})
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [update, count, scrollerRef])

  return range
}

function ViewportMapStrip({items, onOpen, hidden, emptyInView, data}: ViewportProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const {start, end, stride} = useStripWindow(items.length, scrollerRef)
  if (hidden) return null
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current
    if (!el || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
    el.scrollLeft += event.deltaY
    event.preventDefault()
  }
  return (
    <div className="tv-strip pointer-events-none absolute inset-x-0 bottom-[calc(6px+env(safe-area-inset-bottom))] z-20 md:bottom-5">
      <div className="pointer-events-auto mb-0.5 px-4 md:mb-1 md:px-6">
        <span className="flex min-h-11 items-center text-[11px] font-semibold leading-none text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.85)] md:text-[12px]">
          In this area
        </span>
      </div>
      {emptyInView ? (
        <p
          role="status"
          className="pointer-events-auto px-4 pb-2 text-[13px] font-medium text-white/75 md:px-6 md:text-[14px]"
        >
          Nothing in this part of the map. Pan or zoom to explore.
        </p>
      ) : (
        <div
          ref={scrollerRef}
          onWheel={onWheel}
          className="pointer-events-auto flex snap-x snap-mandatory gap-1.5 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] md:gap-2 md:scroll-px-6 md:px-6 [&::-webkit-scrollbar]:hidden"
          style={{
            maskImage: 'linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent)',
          }}
        >
          {start > 0 ? (
            <div aria-hidden className="shrink-0" style={{width: start * stride}} />
          ) : null}
          {items.slice(start, end).map((item) => (
            <StripCard
              key={`${item.kind}-${item.id}`}
              content={stripItemToCard(data, item)}
              onOpen={() => onOpen(toSelected(item))}
              ariaLabel={`Open ${titleOfStripItem(item)}`}
            />
          ))}
          {end < items.length ? (
            <div aria-hidden className="shrink-0" style={{width: (items.length - end) * stride}} />
          ) : null}
        </div>
      )}
    </div>
  )
}

function PileMapStrip({
  data,
  members,
  index,
  onIndexChange,
  onOpen,
  onClose,
  bottomOffset = 0,
}: PileProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    onIndexChange(index)
  }, [index, onIndexChange, members])

  const onScroll = () => {
    const node = scrollerRef.current
    if (!node) return
    const first = node.firstElementChild as HTMLElement | null
    if (!first) return
    const step = first.offsetWidth + 12
    const next = Math.min(members.length - 1, Math.max(0, Math.round(node.scrollLeft / step)))
    if (next !== index) onIndexChange(next)
  }

  return (
    <div
      className="tv-strip pointer-events-none absolute inset-x-0 bottom-[calc(16px+env(safe-area-inset-bottom))] z-20 md:bottom-6 md:left-1/2 md:right-auto md:w-[640px] md:-translate-x-1/2"
      style={bottomOffset > 0 ? {bottom: bottomOffset + 12} : undefined}
    >
      <div className="mb-2 flex justify-center">
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close stack (${index + 1} of ${members.length})`}
          className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-black/80 py-1.5 pl-3.5 pr-3 text-[12px] font-semibold text-white shadow-lg backdrop-blur-md"
        >
          <span>
            {index + 1} of {members.length}
          </span>
          <CloseIcon className="h-3.5 w-3.5 opacity-80" />
        </button>
      </div>
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="pointer-events-auto flex snap-x snap-mandatory gap-3 overflow-x-auto px-[calc(50%-110px)] pb-2 [mask-image:linear-gradient(to_right,transparent,black_24px,black_calc(100%-24px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {members.map((member, i) => {
          const content = memberToCard(data, member)
          if (!content) return null
          return (
            <StripCard
              key={`${member.kind}-${member.id}`}
              content={{...content, active: i === index}}
              onOpen={() => onOpen(member)}
              ariaLabel={`Open ${memberTitle(data, member)}`}
            />
          )
        })}
      </div>
    </div>
  )
}

export function MapStrip(props: MapStripProps) {
  if (props.mode === 'viewport') return <ViewportMapStrip {...props} />
  return <PileMapStrip {...props} />
}