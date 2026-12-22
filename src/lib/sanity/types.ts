import type {DroneRegistryEntry} from '@/lib/pilot'

/** GROQ result type for {@link mapQuery} (from Sanity TypeGen). */
export type {MapQueryResult} from './sanity.types'

export type Geopoint = {
  lat: number
  lng: number
}

export type TrackDoc = {
  _id: string
  title: string
  activity: 'bike' | 'hike' | 'run' | 'other'
  startedAt?: string
  route: {
    type: 'LineString'
    coordinates: string | Array<Geopoint | [number, number]>
  }
  /** Where it is, worked out from GPS on the server (see place-regions.ts). For search. */
  regions?: string[]
  /** Full-path length in meters (from dense GPX); optional until backfill or re-upload. */
  distanceMeters?: number
  photo?: {
    asset?: {_ref: string}
    alt?: string | null
  }
}

export function lineCoordinates(route: {coordinates?: unknown} | undefined): [number, number][] {
  const raw = parseCoordinateList(route?.coordinates)
  const coords: [number, number][] = []
  for (const point of raw) {
    const pair = toLngLat(point)
    if (pair) coords.push(pair)
  }
  return coords
}

function parseCoordinateList(value: unknown): unknown[] {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return Array.isArray(value) ? value : []
}

function toLngLat(point: unknown): [number, number] | null {
  if (Array.isArray(point) && point.length >= 2) {
    const lng = Number(point[0])
    const lat = Number(point[1])
    return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null
  }
  if (point && typeof point === 'object' && 'lng' in point && 'lat' in point) {
    const lng = Number((point as Geopoint).lng)
    const lat = Number((point as Geopoint).lat)
    return Number.isFinite(lng) && Number.isFinite(lat) ? [lng, lat] : null
  }
  return null
}

export type PinDoc = {
  _id: string
  /** The id this photo had before the content was converted; old shared links use it. */
  legacyId?: string
  title: string
  note?: string
  at?: string
  /** Shot with a drone: spotted from a DJI file name, unless switched on or off by hand in the Studio. */
  isDrone?: boolean
  /** The flight or route this photo was taken during or along (linked at upload). */
  flightId?: string | null
  routeId?: string | null
  cameraModel?: string
  /** Where it is, worked out from GPS on the server (see place-regions.ts). For search. */
  regions?: string[]
  location: Geopoint
  photo?: {
    asset?: {_ref: string}
    alt?: string | null
  }
}

export type FlightDoc = {
  _id: string
  title: string
  startedAt?: string
  place?: string
  durationSeconds?: number
  distanceMeters?: number
  maxHeightMeters?: number
  aircraft?: string
  aircraftSerial?: string
  /** Where it is, worked out from GPS on the server (see place-regions.ts). For search. */
  regions?: string[]
  path: {
    type: 'LineString'
    coordinates: string | Array<Geopoint | [number, number]>
  }
}

export type MapData = {
  name: string
  /** From site settings; empty uses {@link DEFAULT_DRONE_REGISTRY}. */
  drones?: DroneRegistryEntry[]
  tracks: TrackDoc[]
  flights: FlightDoc[]
  pins: PinDoc[]
}

export type SelectedItem =
  | {kind: 'track'; id: string; lng?: number; lat?: number; fly?: boolean}
  | {kind: 'flight'; id: string; lng?: number; lat?: number; fly?: boolean}
  | {kind: 'pin'; id: string; fly?: boolean}
