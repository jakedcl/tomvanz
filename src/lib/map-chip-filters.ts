import {
  emptyMapFilters,
  filtersActive,
  normalizeMapFilters,
  toggleAircraft,
  toggleKind,
  togglePilot,
  type FilterOptions,
  type MapFilterState,
  type PhotoKind,
  type RouteKind,
} from './map-filters'
import type {FlightDoc, MapData, PinDoc, TrackDoc} from './sanity/types'

export type MainChip = 'all' | 'flights' | 'routes' | 'photos'

const GROUND_ROUTE_KINDS: RouteKind[] = ['bike', 'hike', 'run', 'other']

/** Which top-level chip matches the current pill state. */
export function mainChipFromState(state: MapFilterState): MainChip {
  const normalized = normalizeMapFilters(state)
  if (!filtersActive(normalized)) return 'all'
  if (normalized.photos && !normalized.routes) return 'photos'
  if (normalized.routes && !normalized.photos) {
    const kinds = normalized.routeKinds
    if (kinds.length === 1 && kinds[0] === 'flights') return 'flights'
    if (kinds.every((k) => k !== 'flights') || (kinds.length > 0 && !kinds.includes('flights'))) {
      return 'routes'
    }
    if (kinds.includes('flights') && kinds.length === 1) return 'flights'
    return 'routes'
  }
  return 'all'
}

function groundKindsForData(options: FilterOptions): RouteKind[] {
  return GROUND_ROUTE_KINDS.filter((kind) => options.routeKinds.some((pill) => pill.kind === kind))
}

/** Apply a main chip (replaces pill groups per spec: one world at a time). */
export function stateFromMainChip(chip: MainChip, options: FilterOptions, query = ''): MapFilterState {
  if (chip === 'all') return {...emptyMapFilters, query}
  if (chip === 'photos') {
    return normalizeMapFilters({...emptyMapFilters, query, photos: true, routes: false})
  }
  if (chip === 'flights') {
    return normalizeMapFilters({
      ...emptyMapFilters,
      query,
      photos: false,
      routes: true,
      routeKinds: ['flights'],
    })
  }
  const kinds = groundKindsForData(options)
  return normalizeMapFilters({
    ...emptyMapFilters,
    query,
    photos: false,
    routes: true,
    routeKinds: kinds.length > 0 ? kinds : [...GROUND_ROUTE_KINDS],
  })
}

/** Toggle a sub-chip; when every route sub-chip is off, fall back to All. */
export function toggleMapSubChip(
  state: MapFilterState,
  kind: PhotoKind | RouteKind,
  options: FilterOptions,
): MapFilterState {
  const next = toggleKind(state, kind)
  const normalized = normalizeMapFilters(next)
  if (mainChipFromState(state) === 'routes' && normalized.routes && normalized.routeKinds.length === 0) {
    return stateFromMainChip('all', options, state.query)
  }
  return normalized
}

export function toggleMapAircraft(state: MapFilterState, model: string): MapFilterState {
  return normalizeMapFilters(toggleAircraft(state, model))
}

export function toggleMapPilot(state: MapFilterState, pilot: string): MapFilterState {
  return normalizeMapFilters(togglePilot(state, pilot))
}

export type StripItem =
  | {kind: 'flight'; id: string; flight: FlightDoc; cover: PinDoc['photo']}
  | {kind: 'track'; id: string; track: TrackDoc; cover: TrackDoc['photo']}
  | {kind: 'pin'; id: string; pin: PinDoc}

/** First linked photo for a flight (by pin flightId), else undefined. */
export function coverPhotoForFlight(data: MapData, flightId: string): PinDoc['photo'] | undefined {
  const pin = data.pins.find((p) => p.flightId === flightId && p.photo?.asset)
  return pin?.photo
}

/** Route cover: the route's own photo field. */
export function coverPhotoForTrack(track: TrackDoc): TrackDoc['photo'] | undefined {
  return track.photo?.asset ? track.photo : undefined
}

/** Photo belongs on the strip only if not already the cover of its linked flight/route card. */
export function stripPhotoPins(data: MapData, shown: MapData): PinDoc[] {
  const covered = new Set<string>()
  for (const flight of shown.flights) {
    if (coverPhotoForFlight(data, flight._id)) covered.add(coveredPhotoIdForFlight(data, flight._id)!)
  }
  for (const track of shown.tracks) {
    if (coverPhotoForTrack(track)) {
      const own = track.photo?.asset ? `track:${track._id}` : null
      if (own) covered.add(own)
    }
  }
  return shown.pins.filter((pin) => {
    if (!pin.photo?.asset) return false
    if (pin.flightId && coverPhotoForFlight(data, pin.flightId)) {
      const coverId = coveredPhotoIdForFlight(data, pin.flightId)
      if (coverId === pin._id) return false
    }
    if (pin.routeId) {
      const track = shown.tracks.find((t) => t._id === pin.routeId)
      if (track && coverPhotoForTrack(track)) return false
    }
    return true
  })
}

function coveredPhotoIdForFlight(data: MapData, flightId: string): string | undefined {
  return data.pins.find((p) => p.flightId === flightId && p.photo?.asset)?._id
}

export function latestStripItems(data: MapData, shown: MapData): StripItem[] {
  const items: StripItem[] = []
  for (const flight of shown.flights) {
    const cover = coverPhotoForFlight(data, flight._id)
    if (cover?.asset) items.push({kind: 'flight', id: flight._id, flight, cover})
  }
  for (const track of shown.tracks) {
    const cover = coverPhotoForTrack(track)
    if (cover?.asset) items.push({kind: 'track', id: track._id, track, cover})
  }
  for (const pin of stripPhotoPins(data, shown)) {
    items.push({kind: 'pin', id: pin._id, pin})
  }
  const dateOf = (iso?: string) => (iso ? new Date(iso).getTime() : null)
  items.sort((a, b) => {
    const da =
      a.kind === 'pin'
        ? dateOf(a.pin.at)
        : a.kind === 'flight'
          ? dateOf(a.flight.startedAt)
          : dateOf(a.track.startedAt)
    const db =
      b.kind === 'pin'
        ? dateOf(b.pin.at)
        : b.kind === 'flight'
          ? dateOf(b.flight.startedAt)
          : dateOf(b.track.startedAt)
    if (da == null && db == null) return 0
    if (da == null) return 1
    if (db == null) return -1
    return db - da
  })
  return items
}