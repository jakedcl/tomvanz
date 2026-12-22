'use client'

import {useCallback, useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {CloseIcon} from './CloseIcon'
import {ElevationChart} from './ElevationChart'
import {FlightAltitudeChart} from './FlightAltitudeChart'
import {ReplayControls} from './ReplayControls'
import {MapItemIcon} from './MapItemIcon'
import {PhotoShape} from './shapes'
import {type RouteScrubPoint} from '@/lib/elevation'
import {formatMiles} from '@/lib/geo'
import type {FlightSeriesSample} from '@/lib/flight-log'
import type {ReplayController} from '@/lib/flyover/replay-controller'
import {flightReplayTrack, routeReplayTrack} from '@/lib/flyover/replay-track'
import {trackMiles} from '@/lib/track-mileage'
import type {SanityImageSource} from '@sanity/image-url'
import {
  infoCardCoverImage,
  infoCardLightboxImage,
  infoCardPanelExpandedImage,
  infoCardPanelPreviewImage,
  sanityImageAlt,
  sanityImageAspectRatio,
  urlFor,
} from '@/lib/sanity/image'
import {lineCoordinates, type MapData, type SelectedItem} from '@/lib/sanity/types'
import type {SnapName} from '@/lib/sheet-snap'
import {formatMapDate} from '@/lib/format-map-date'
import {
  dominantFlightModePill,
  formatSpeedMph,
  maxSpeedMphFromSeries,
} from '@/lib/flight-display'
import {footRouteDashed, trackColor} from '@/lib/track-color'
import {photoLink} from '@/lib/photo-link'
import {aerialInfoCardStats, flightInfoCardStats} from '@/lib/map-item-labels'
import {droneRegistry, flightDroneColor, pinDroneColor} from '@/lib/pilot'

type Props = {
  data: MapData
  /** Flights used to resolve linked pilots (full list, not pill-filtered). */
  flightsForPilot?: MapData['flights']
  selected: SelectedItem
  onClose: () => void
  onFlightScrub?: (sample: FlightSeriesSample | null) => void
  onRouteScrub?: (point: RouteScrubPoint | null) => void
  onOpenPhoto?: (id: string) => void
  /** A photo's route or flight chip was tapped: open it (flies the map there). */
  onOpenItem?: (item: SelectedItem) => void
  /** The replay of this flight or route (loaded here once its path is known). */
  replay?: ReplayController
  /** Starts the replay (the map also switches 3D on). */
  onPlay?: () => void | Promise<void>
  replayPreparing?: boolean
  /** `panel`: shown inside the sidebar or the sheet (no floating-card frame or close button; the panel has a back control). */
  variant?: 'card' | 'panel'
  /** Phone sheet: title lives in the sheet header — skip the duplicate block here. */
  hideHeader?: boolean
  /** Mobile sheet snap (collapse inline photo when the sheet is lowered). */
  sheetSnap?: SnapName
  /** Raised when the inline photo hero expands or collapses (panel photos only). */
  onPhotoExpandedChange?: (expanded: boolean) => void
}

type LinkedPhoto = {_id: string; title?: string; photo?: {asset?: {_ref: string}}}

type CardModel = {
  title: string
  eyebrow: string
  stats: string[]
  body: string | null
  image: SanityImageSource | null
  imageAlt: string
  accent: string
  /** Show the little photo symbol beside the label. */
  isPhoto: boolean
  dashed: boolean
}

function activityLabel(activity: string) {
  if (activity === 'bike') return 'Bike'
  if (activity === 'hike') return 'Hike'
  if (activity === 'run') return 'Run'
  return 'Track'
}

function cardModel(data: MapData, selected: SelectedItem, flightsForPilot: MapData['flights']): CardModel | null {
  const registry = droneRegistry(data.drones)
  if (selected.kind === 'flight') {
    const flight = data.flights.find((item) => item._id === selected.id)
    if (!flight) return null
    const stats = flightInfoCardStats(flight, registry)
    return {
      title: flight.title,
      eyebrow: 'Flight',
      stats,
      body: null,
      image: null,
      imageAlt: flight.title,
      accent: flightDroneColor(flight, registry),
      isPhoto: false,
      dashed: false,
    }
  }

  if (selected.kind === 'track') {
    const track = data.tracks.find((item) => item._id === selected.id)
    if (!track) return null
    const when = formatMapDate(track.startedAt) ?? undefined
    const miles = trackMiles(track)
    const stats = [when, miles ? formatMiles(miles) : null].filter((item): item is string =>
      Boolean(item),
    )
    return {
      title: track.title,
      eyebrow: activityLabel(track.activity),
      stats,
      body: null,
      image: track.photo?.asset ? track.photo : null,
      imageAlt: sanityImageAlt(track.photo, track.title),
      accent: trackColor(track.activity),
      isPhoto: false,
      dashed: footRouteDashed(track.activity),
    }
  }

  const pin = data.pins.find((item) => item._id === selected.id)
  if (!pin) return null
  const stats = pin.isDrone
    ? aerialInfoCardStats(pin, flightsForPilot, registry)
    : ([formatMapDate(pin.at)].filter((item): item is string => Boolean(item)) as string[])
  return {
    title: pin.title,
    eyebrow: pin.isDrone ? 'Aerial' : 'Photo',
    stats,
    body: pin.note ?? null,
    image: pin.photo?.asset ? pin.photo : null,
    imageAlt: sanityImageAlt(pin.photo, pin.title),
    accent: pin.isDrone ? pinDroneColor(pin, flightsForPilot, registry) : '#111',
    isPhoto: true,
    dashed: false,
  }
}

function Lightbox({
  image,
  alt,
  onClose,
}: {
  image: SanityImageSource
  alt: string
  onClose: () => void
}) {
  const {src, srcSet, sizes} = infoCardLightboxImage(image)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return createPortal(
    <div
      role="dialog"
      aria-label={alt}
      onClick={onClose}
      className="tv-lightbox fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        className="max-h-full max-w-full rounded-lg object-contain"
      />
      <button
        type="button"
        aria-label="Close photo"
        onClick={onClose}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-md transition hover:bg-white/25"
      >
        <CloseIcon className="h-[18px] w-[18px]" />
      </button>
    </div>,
    document.body,
  )
}

function PointerColor({light}: {light: boolean}) {
  const ref = useRef<HTMLSpanElement | null>(null)
  useEffect(() => {
    ref.current?.closest<HTMLElement>('.tv-popup')?.style.setProperty('--tip', light ? '#ffffff' : '#0c0c0c')
  }, [light])
  return <span ref={ref} hidden />
}

/** "Flight · name" / "Route · name" under a photo: tap to open what it was taken during or along. */
function LinkedItemChip({data, selected, onOpenItem, className = ''}: {data: MapData; selected: SelectedItem; onOpenItem?: (item: SelectedItem) => void; className?: string}) {
  const link = selected.kind === 'pin' && onOpenItem ? photoLink(data, selected.id) : null
  if (!link) return null
  return (
    <button
      type="button"
      onClick={() => onOpenItem?.(link.target)}
      data-testid="linked-item-chip"
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full bg-black/[0.06] px-3 py-1 text-[12px] font-medium text-black/75 active:scale-95 ${className}`}
    >
      <span className="shrink-0 text-black/45">{link.kind === 'flight' ? 'Flight' : 'Route'}</span>
      <span className="truncate">{link.title}</span>
      <span aria-hidden className="shrink-0 text-black/45">›</span>
    </button>
  )
}

/** Map-anchored popup for a selected photo pin (not the bottom strip). */
export function PhotoMapPopupCard({data, flightsForPilot, selected, onClose, onOpenItem}: Props) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (expanded) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, expanded])

  const flights = flightsForPilot ?? data.flights
  const card = cardModel(data, selected, flights)
  if (!card || selected.kind !== 'pin') return null

  const cover = card.image ? infoCardCoverImage(card.image) : null
  const untitled = card.title.trim() === ''
  const headline = untitled ? (card.stats[0] ?? '') : card.title
  const chips = untitled ? card.stats.slice(1) : card.stats
  const linked = selected.kind === 'pin' && onOpenItem ? photoLink(data, selected.id) : null
  const hasDetails = chips.length > 0 || Boolean(card.body) || Boolean(linked)
  const hasCaption = Boolean(headline) || Boolean(card.eyebrow)

  const share = async () => {
    const url = new URL('/map', window.location.origin)
    url.searchParams.set('photo', selected.id)
    try {
      if (navigator.share) {
        await navigator.share({title: card.title, url: url.toString()})
        return
      }
    } catch (error) {
      if ((error as Error).name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(url.toString())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked */
    }
  }

  const frame =
    'tv-card w-[min(340px,calc(100vw-24px))] max-h-[var(--card-max,520px)] overflow-y-auto overflow-x-hidden rounded-[22px] bg-white shadow-[0_24px_64px_rgba(0,0,0,0.3)] ring-1 ring-black/5'

  const popupPhotoMaxH =
    'max-h-[min(420px,calc(var(--card-max,520px)-48px))]'

  return (
    <article className={frame}>
      <PointerColor light={hasDetails} />
      <div className="relative w-full shrink-0 bg-neutral-900">
        {cover ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label="View photo full size"
            className="tv-press block w-full cursor-zoom-in"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={cover.src}
              srcSet={cover.srcSet}
              sizes={cover.sizes}
              alt={card.imageAlt}
              className={`block h-auto w-full max-w-full object-contain ${popupPhotoMaxH}`}
            />
          </button>
        ) : (
          <div className="flex min-h-[120px] w-full items-center justify-center bg-neutral-900">
            <PhotoShape className="h-10 w-10 text-white/40" />
          </div>
        )}
        {cover && hasCaption ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
        ) : null}
        <button
          type="button"
          onClick={share}
          aria-label="Share link"
          className="absolute left-3 top-3 flex h-9 items-center gap-1.5 rounded-full bg-black/35 px-3 text-[12px] font-semibold text-white backdrop-blur-md active:scale-95"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 3v12M12 3l-4 4M12 3l4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
          </svg>
          {copied ? 'Copied' : 'Share'}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md active:scale-95"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 text-white">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75">
            {card.isPhoto ? <PhotoShape className="h-3.5 w-3.5 text-white" /> : null}
            {card.eyebrow}
          </p>
          {headline ? (
            <h2 className="mt-1 text-[22px] font-bold leading-[1.1] tracking-tight [text-shadow:0_1px_12px_rgba(0,0,0,0.35)]">
              {headline}
            </h2>
          ) : null}
        </div>
      </div>
      {hasDetails ? (
        <div className="px-4 pb-4 pt-3.5">
          {linked ? <LinkedItemChip data={data} selected={selected} onOpenItem={onOpenItem} className={chips.length > 0 || card.body ? 'mb-2' : ''} /> : null}
          {chips.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {chips.map((stat) => (
                <span key={stat} className="rounded-full bg-black/[0.06] px-3 py-1 text-[12px] font-medium text-black/70">
                  {stat}
                </span>
              ))}
            </div>
          ) : null}
          {card.body ? (
            <p className={`${chips.length ? 'mt-3' : ''} text-[14px] leading-relaxed text-black/70`}>{card.body}</p>
          ) : null}
        </div>
      ) : null}
      {expanded && card.image ? <Lightbox image={card.image} alt={card.imageAlt} onClose={() => setExpanded(false)} /> : null}
    </article>
  )
}

export function InfoCard({
  data,
  flightsForPilot,
  selected,
  onClose,
  onFlightScrub,
  onRouteScrub,
  onOpenPhoto,
  onOpenItem,
  replay,
  onPlay,
  replayPreparing = false,
  variant = 'card',
  hideHeader = false,
  sheetSnap,
  onPhotoExpandedChange,
}: Props) {
  const [thumbLightbox, setThumbLightbox] = useState(false)
  const [photoExpanded, setPhotoExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  const [linkedPhotos, setLinkedPhotos] = useState<LinkedPhoto[]>([])
  // Which flight the series belongs to, so a slow load can never show one flight's log on another.
  const [seriesState, setSeriesState] = useState<{id: string; series: FlightSeriesSample[]} | null>(null)
  const flightSeries = seriesState?.id === selected.id ? seriesState.series : null
  const track = selected.kind === 'track' ? data.tracks.find((item) => item._id === selected.id) : undefined
  const flight = selected.kind === 'flight' ? data.flights.find((item) => item._id === selected.id) : undefined
  const [routeState, setRouteState] = useState<{id: string; coords: [number, number][]} | null>(null)
  /** Full-res path for replay/elevation only (from /api/track); never the thinned homepage map payload. */
  const routeCoords =
    selected.kind === 'track' && routeState?.id === selected.id ? routeState.coords : null
  const flights = flightsForPilot ?? data.flights
  const card = cardModel(data, selected, flights)

  // Give the replay this flight's or route's path once it's known, and take it back when the card goes away.
  const trackActivity = track?.activity
  useEffect(() => {
    if (!replay) return
    if (selected.kind === 'track' && routeCoords) replay.load(routeReplayTrack(routeCoords, trackActivity))
    else if (selected.kind === 'flight' && flightSeries) replay.load(flightReplayTrack(flightSeries))
    else replay.load(null)
    return () => replay.load(null)
  }, [replay, selected.kind, routeCoords, trackActivity, flightSeries])

  useEffect(() => {
    if (selected.kind !== 'flight' && selected.kind !== 'track') return
    const path =
      selected.kind === 'flight'
        ? `/api/flight/${encodeURIComponent(selected.id)}`
        : `/api/track/${encodeURIComponent(selected.id)}`
    let cancelled = false
    fetch(path)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((payload: {photos?: LinkedPhoto[]; series?: string | null; coordinates?: string | null}) => {
        if (cancelled) return
        setLinkedPhotos(payload.photos ?? [])
        if (selected.kind === 'flight') {
          if (payload.series) {
            try {
              setSeriesState({id: selected.id, series: JSON.parse(payload.series) as FlightSeriesSample[]})
            } catch {
              setSeriesState({id: selected.id, series: []})
            }
          } else {
            setSeriesState({id: selected.id, series: []})
          }
        }
        if (selected.kind === 'track' && payload.coordinates) {
          const full = lineCoordinates({coordinates: payload.coordinates})
          if (full.length >= 2) setRouteState({id: selected.id, coords: full})
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLinkedPhotos([])
          if (selected.kind === 'flight') setSeriesState({id: selected.id, series: []})
        }
      })
    return () => {
      cancelled = true
    }
  }, [selected.id, selected.kind])

  const sheetAllowsPhotoExpand = sheetSnap === undefined || sheetSnap !== 'peek'
  // On a phone a landscape photo already fills the sheet's width, so there is no bigger size to offer.
  const photoAspect = card?.image ? sanityImageAspectRatio(card.image) : undefined
  const photoFillsSheet = sheetSnap !== undefined && photoAspect !== undefined && photoAspect >= 1
  const showPhotoExpanded = photoExpanded && sheetAllowsPhotoExpand && !photoFillsSheet

  const setPanelPhotoExpanded = useCallback(
    (next: boolean) => {
      setPhotoExpanded(next)
      onPhotoExpandedChange?.(next)
    },
    [onPhotoExpandedChange],
  )

  const togglePanelPhoto = () => setPanelPhotoExpanded(!showPhotoExpanded)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (showPhotoExpanded) {
        event.stopPropagation()
        setPanelPhotoExpanded(false)
        return
      }
      if (thumbLightbox) {
        event.stopPropagation()
        setThumbLightbox(false)
        return
      }
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, showPhotoExpanded, thumbLightbox, setPanelPhotoExpanded])

  if (!card) return null

  const cover = card.image ? infoCardCoverImage(card.image) : null
  const fullPhoto = card.image ? infoCardPanelExpandedImage(card.image) : null
  const previewPhoto = card.image ? infoCardPanelPreviewImage(card.image) : null

  const share = async () => {
    const url = new URL('/map', window.location.origin)
    const key = selected.kind === 'pin' ? 'photo' : selected.kind === 'flight' ? 'flight' : 'track'
    url.searchParams.set(key, selected.id)
    try {
      if (navigator.share) {
        await navigator.share({title: card.title, url: url.toString()})
        return
      }
    } catch (error) {
      if ((error as Error).name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(url.toString())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard blocked: nothing more we can do */
    }
  }

  const panelExpandedDesktop =
    variant === 'panel' && showPhotoExpanded ? 'md:w-max md:max-w-full' : ''
  const frame =
    variant === 'panel'
      ? `tv-panel-detail w-full overflow-x-hidden ${panelExpandedDesktop}`
      : 'tv-card tv-sheet w-full overflow-x-hidden rounded-3xl tv-glass-2 shadow-[0_16px_48px_rgba(0,0,0,0.45)] md:shadow-[0_16px_48px_rgba(0,0,0,0.45)]'

  const untitled = card.title.trim() === ''
  const headline = untitled ? (card.stats[0] ?? '') : card.title
  const baseChips = untitled ? card.stats.slice(1) : card.stats
  const hasRoute = Boolean(routeCoords && routeCoords.length >= 2)
  const isFlight = selected.kind === 'flight' && Boolean(flight)
  const topSpeed =
    isFlight && flightSeries && flightSeries.length > 0 ? maxSpeedMphFromSeries(flightSeries) : null
  const modePill =
    isFlight && flightSeries && flightSeries.length > 0 ? dominantFlightModePill(flightSeries) : null
  const detailLine = baseChips.join(' · ')
  const linkedForSelection =
    selected.kind === 'flight' || selected.kind === 'track' ? linkedPhotos : []
  const thumbSrc = cover
    ? cover.src
    : null

  /** Reserve space for the panel Close row and Show less bar; title/meta sit below and scroll. */
  const expandedPhotoMaxH =
    'max-md:max-h-[min(calc(100dvh-200px-env(safe-area-inset-bottom)),1200px)] md:max-h-[min(900px,calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--tv-bar-height,56px)-160px))]'

  const panelPhotoHero =
    variant === 'panel' && card.isPhoto && fullPhoto && photoFillsSheet ? (
      <div className="relative w-full shrink-0 bg-neutral-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fullPhoto.src}
          srcSet={fullPhoto.srcSet}
          sizes={fullPhoto.sizes}
          alt={card.imageAlt}
          style={{aspectRatio: photoAspect}}
          className={`block h-auto w-full object-contain ${expandedPhotoMaxH}`}
        />
      </div>
    ) : variant === 'panel' && card.isPhoto && previewPhoto && fullPhoto ? (
      <div
        data-photo-expanded={showPhotoExpanded ? 'true' : 'false'}
        className={`relative shrink-0 bg-neutral-900 transition-[max-height] duration-300 motion-reduce:transition-none ${showPhotoExpanded ? 'w-full md:w-max md:max-w-full' : 'w-full'}`}
      >
        <div
          className={`relative ${showPhotoExpanded ? 'w-full max-md:px-0 md:w-max md:max-w-full' : 'flex w-full justify-center'}`}
        >
          <div className={showPhotoExpanded ? 'block w-full md:inline-block md:w-auto' : 'block max-w-full'}>
            <button
              type="button"
              onClick={togglePanelPhoto}
              aria-label={showPhotoExpanded ? 'Show smaller photo preview' : 'View photo full size in panel'}
              aria-expanded={showPhotoExpanded}
              className={
                showPhotoExpanded
                  ? 'tv-press block w-full max-md:max-w-full md:inline-block md:w-auto'
                  : 'tv-press block w-full cursor-zoom-in'
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={showPhotoExpanded ? fullPhoto.src : previewPhoto.src}
                srcSet={showPhotoExpanded ? fullPhoto.srcSet : previewPhoto.srcSet}
                sizes={showPhotoExpanded ? fullPhoto.sizes : previewPhoto.sizes}
                alt={card.imageAlt}
                className={
                  showPhotoExpanded
                    ? `block h-auto w-full max-w-full object-contain ${expandedPhotoMaxH} md:h-auto md:w-auto md:max-w-[min(960px,calc(100vw-120px))]`
                    : `block h-auto w-auto max-w-full object-contain max-md:w-full max-md:max-h-[50dvh] md:max-h-[min(640px,58dvh)]`
                }
              />
            </button>
          </div>
        </div>
        <div
          className={
            showPhotoExpanded
              ? 'flex justify-end border-t border-white/10 px-3 py-2'
              : 'pointer-events-none absolute inset-x-0 bottom-0 flex justify-end p-2 md:p-4'
          }
        >
          <button
            type="button"
            onClick={togglePanelPhoto}
            aria-expanded={showPhotoExpanded}
            className="tv-press pointer-events-auto inline-flex min-h-11 items-center rounded-full bg-black/55 px-4 py-2 text-[13px] font-semibold text-white backdrop-blur-sm md:text-[14px]"
          >
            {showPhotoExpanded ? 'Show less' : 'View full size'}
          </button>
        </div>
      </div>
    ) : null

  const shareButton = (className: string) => (
    <button
      type="button"
      onClick={share}
      aria-label="Share link"
      className={className}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
        <path d="M12 3v12M12 3l-4 4M12 3l4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
      </svg>
    </button>
  )

  const metaBlock = (
    <div className={hideHeader ? 'flex items-start gap-2 px-3 pb-1 pt-1.5' : ''}>
      <div className="min-w-0 flex-1">
        {detailLine ? (
          <p
            className={`text-[11px] leading-snug text-black/60 [overflow-wrap:anywhere] md:text-[12px] ${hideHeader ? '' : 'mt-1'}`}
          >
            {detailLine}
          </p>
        ) : null}
        <LinkedItemChip data={data} selected={selected} onOpenItem={onOpenItem} className="mt-1" />
        {isFlight && (topSpeed != null || modePill) ? (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {topSpeed != null ? (
              <span className="shrink-0 rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-black/70 md:text-[11px]">
                {formatSpeedMph(topSpeed)}
              </span>
            ) : null}
            {modePill ? (
              <span className="shrink-0 rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-black/70 md:text-[11px]">
                {modePill}
              </span>
            ) : null}
          </div>
        ) : null}
        {card.body ? (
          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-black/65 md:text-[12px]">{card.body}</p>
        ) : null}
      </div>
      {hideHeader ? shareButton('tv-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/[0.06] text-black/70 active:scale-95') : null}
    </div>
  )

  return (
    <article className={frame}>
      {panelPhotoHero}
      {hideHeader ? null : (
        <div className={`flex gap-3 p-3 ${variant === 'panel' && card.isPhoto && cover ? 'pt-3' : ''}`}>
          {variant === 'panel' && card.isPhoto && cover ? null : card.isPhoto && thumbSrc ? (
            <StripThumb hasCover onOpen={() => setThumbLightbox(true)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={thumbSrc} alt={card.imageAlt} className="h-full w-full object-contain bg-neutral-900" />
            </StripThumb>
          ) : !card.isPhoto ? (
            <div
              className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl ring-1 ring-black/10"
              aria-hidden
            >
              <MapItemIcon
                kind={selected.kind === 'flight' ? 'flight' : 'track'}
                accent={card.accent}
                activity={track?.activity}
                dashed={card.dashed}
              />
            </div>
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45">
                  {card.isPhoto ? <PhotoShape className="h-3 w-3" /> : null}
                  {card.eyebrow}
                </p>
                {headline ? (
                  <h2 className="mt-0.5 truncate text-[17px] font-bold leading-tight tracking-tight text-black">
                    {headline}
                  </h2>
                ) : null}
                {metaBlock}
              </div>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={share}
                  aria-label="Share link"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.06] text-black/70 active:scale-95"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                    <path d="M12 3v12M12 3l-4 4M12 3l4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
                  </svg>
                </button>
                {variant === 'card' ? (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black/[0.06] text-black/70 active:scale-95"
                  >
                    <CloseIcon className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      )}
      {hideHeader ? metaBlock : null}
      {linkedForSelection.length > 0 ? (
        <div className="px-3 pb-0.5 pt-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-black/45 md:text-[11px]">
            {selected.kind === 'flight' ? 'Photos from this flight' : 'Photos from this route'}
          </p>
        </div>
      ) : null}
      {linkedForSelection.length > 0 ? (
        <div className="flex gap-1 overflow-x-auto px-3 pb-1.5">
          {linkedForSelection.map((item) => {
            const thumb = item.photo?.asset ? urlFor(item.photo).width(120).height(90).fit('crop').url() : null
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => onOpenPhoto?.(item._id)}
                className="h-10 w-12 shrink-0 overflow-hidden rounded-md ring-1 ring-black/10 md:h-12 md:w-14"
                aria-label={item.title?.trim() || 'Linked photo'}
              >
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full items-center justify-center bg-neutral-200 text-[9px] text-black/50">Photo</span>
                )}
              </button>
            )
          })}
        </div>
      ) : null}
      {replay && onPlay && (variant === 'card' || variant === 'panel') ? (
        <ReplayControls
          replay={replay}
          onPlay={onPlay}
          preparing={replayPreparing}
          variant={variant === 'panel' ? 'panel' : 'light'}
          compact={variant === 'panel' && hideHeader}
        />
      ) : null}
      {hasRoute && routeCoords ? (
        <div className="px-3 pb-1.5 md:pb-2">
          <ElevationChart
            compact
            darkPanel={variant === 'panel'}
            coords={routeCoords}
            color={card.accent}
            onScrub={onRouteScrub}
            replay={replay}
          />
        </div>
      ) : null}
      {isFlight && flight && onFlightScrub ? (
        <div className="px-3 pb-3 md:pb-4">
          <FlightAltitudeChart
            key={flight._id}
            flightId={flight._id}
            durationSeconds={flight.durationSeconds}
            color={card.accent}
            onScrub={onFlightScrub}
            series={flightSeries}
            replay={replay}
            compact={hideHeader}
            darkPanel={variant === 'panel'}
          />
        </div>
      ) : null}

      {thumbLightbox && card.image ? (
        <Lightbox image={card.image} alt={card.imageAlt} onClose={() => setThumbLightbox(false)} />
      ) : null}
      {copied ? <p className="sr-only" role="status">Link copied</p> : null}
    </article>
  )
}

function StripThumb({
  hasCover,
  children,
  onOpen,
}: {
  hasCover: boolean
  children?: React.ReactNode
  onOpen?: () => void
}) {
  if (hasCover && onOpen) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label="View photo full size"
        className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-neutral-900 ring-1 ring-black/10"
      >
        {children}
      </button>
    )
  }
  return (
    <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-neutral-900 ring-1 ring-black/10" aria-hidden>
      {children}
    </div>
  )
}
