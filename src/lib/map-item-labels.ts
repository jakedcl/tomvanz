import {aircraftFromCameraModel} from './dji-camera'
import {formatFeet} from './elevation'
import {formatDurationSeconds} from './format-duration'
import {formatMapDate} from './format-map-date'
import {formatMiles} from './geo'
import type {DroneRegistryEntry} from './pilot'
import {resolveFlightPilot, resolvePhotoPilot} from './pilot'
import type {FlightDoc, PinDoc, TrackDoc} from './sanity/types'

/** Display-friendly drone model (strip redundant DJI prefix on narrow UI). */
export function shortenAircraftModel(aircraft: string | undefined): string | undefined {
  const model = aircraft?.trim()
  if (!model) return undefined
  const short = model.replace(/\bDJI\s+/gi, '').trim()
  return short || model
}

export function aircraftModelForPin(
  pin: Pick<PinDoc, 'isDrone' | 'flightId' | 'cameraModel'>,
  flights: FlightDoc[],
): string | undefined {
  if (!pin.isDrone) return undefined
  const flight = pin.flightId ? flights.find((item) => item._id === pin.flightId) : undefined
  return flight?.aircraft?.trim() || aircraftFromCameraModel(pin.cameraModel)
}

export const SEARCH_TRACK_KIND_LABEL: Record<string, string> = {
  bike: 'Bike',
  hike: 'Hike',
  run: 'Run',
  other: 'Route',
}

export function searchResultKindLabel(
  kind: 'pin' | 'track' | 'flight',
  options: {
    isDrone?: boolean
    activity?: string
    aircraft?: string
    pin?: PinDoc
    flights?: FlightDoc[]
  },
): string {
  if (kind === 'flight') {
    const model = shortenAircraftModel(options.aircraft)
    return model ? `Flight · ${model}` : 'Flight'
  }
  if (kind === 'track') {
    return SEARCH_TRACK_KIND_LABEL[options.activity ?? 'other'] ?? 'Route'
  }
  if (options.isDrone) {
    const model =
      options.pin && options.flights
        ? shortenAircraftModel(aircraftModelForPin(options.pin, options.flights))
        : shortenAircraftModel(options.aircraft)
    return model ? `Aerial · ${model}` : 'Aerial'
  }
  return 'Photo'
}

export function formatSearchResultMeta(parts: {
  label: string
  date?: string | null
  miles?: number | null
  region?: string
}): string {
  const {label, date, miles, region} = parts
  return [label, region, date, miles != null && miles > 0 ? formatMiles(miles) : null].filter(Boolean).join(' · ')
}

/** Text above the date on portrait strip cards (no pilot credit). */
export function stripCardMetaLine(
  item:
    | {kind: 'pin'; pin: PinDoc}
    | {kind: 'flight'; flight: FlightDoc}
    | {kind: 'track'; track: TrackDoc},
  options?: {flights?: FlightDoc[]; milesForTrack?: (track: TrackDoc) => number | null},
): string | undefined {
  const flights = options?.flights ?? []
  if (item.kind === 'flight') {
    const flight = item.flight
    const parts = [
      shortenAircraftModel(flight.aircraft),
      flight.distanceMeters != null && flight.distanceMeters > 0
        ? formatMiles(flight.distanceMeters / 1609.344)
        : null,
      formatDurationSeconds(flight.durationSeconds),
    ].filter((part): part is string => Boolean(part))
    return parts.length > 0 ? parts.join(' · ') : undefined
  }
  if (item.kind === 'pin' && item.pin.isDrone) {
    return shortenAircraftModel(aircraftModelForPin(item.pin, flights))
  }
  if (item.kind === 'track' && options?.milesForTrack) {
    const miles = options.milesForTrack(item.track)
    return miles != null && miles > 0 ? formatMiles(miles) : undefined
  }
  return undefined
}

export function flightInfoCardStats(flight: FlightDoc, registry: DroneRegistryEntry[]): string[] {
  const when = formatMapDate(flight.startedAt) ?? undefined
  const miles =
    flight.distanceMeters != null && flight.distanceMeters > 0
      ? formatMiles(flight.distanceMeters / 1609.344)
      : null
  const duration = formatDurationSeconds(flight.durationSeconds) ?? undefined
  const maxHt =
    flight.maxHeightMeters != null ? `${formatFeet(flight.maxHeightMeters * 3.28084)} max` : null
  const model = shortenAircraftModel(flight.aircraft) || flight.aircraft?.trim() || null
  const pilot = resolveFlightPilot(flight, registry)
  return [when, flight.place, duration, miles, maxHt, model, pilot].filter((part): part is string =>
    Boolean(part),
  )
}

export function aerialInfoCardStats(
  pin: PinDoc,
  flights: FlightDoc[],
  registry: DroneRegistryEntry[],
): string[] {
  const when = formatMapDate(pin.at) ?? undefined
  const model = shortenAircraftModel(aircraftModelForPin(pin, flights))
  const pilot = resolvePhotoPilot(pin, flights, registry)
  return [when, model, pilot].filter((part): part is string => Boolean(part))
}