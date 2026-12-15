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
import type {ResultItem} from './map-filters'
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
  return normalizeMapFilters({
    ...emptyMapFilters,
    query,
    photos: false,
    routes: true,
    routeKinds: [],
  })
}

/** Toggle a sub-chip; when every route sub-chip is off, fall back to All. */
export function toggleMapSubChip(
  state: MapFilterState,
  kind: PhotoKind | RouteKind,
  options: FilterOptions,
): MapFilterState {
  const next = toggleKind(state, kind)
  return normalizeMapFilters(next)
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
    if (pin.flightId) {
      const flightInStrip = shown.flights.some((f) => f._id === pin.flightId)
      if (flightInStrip && coverPhotoForFlight(data, pin.flightId)) {
        const coverId = coveredPhotoIdForFlight(data, pin.flightId)
        if (coverId === pin._id) return false
      }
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

/** Build strip cards from filtered result rows (cover photos and pin dedupe rules). */
export function stripItemsForResults(allData: MapData, shown: MapData, ordered: ResultItem[]): StripItem[] {
  const stripPinIds = new Set(stripPhotoPins(allData, shown).map((pin) => pin._id))
  const items: StripItem[] = []
  for (const row of ordered) {
    if (row.kind === 'flight') {
      const flight = shown.flights.find((f) => f._id === row.id)
      if (!flight) continue
      const cover = coverPhotoForFlight(allData, flight._id)
      if (cover?.asset) items.push({kind: 'flight', id: flight._id, flight, cover})
      continue
    }
    if (row.kind === 'track') {
      const track = shown.tracks.find((t) => t._id === row.id)
      if (!track) continue
      const cover = coverPhotoForTrack(track)
      if (cover?.asset) items.push({kind: 'track', id: track._id, track, cover})
      continue
    }
    if (!stripPinIds.has(row.id)) continue
    const pin = shown.pins.find((p) => p._id === row.id)
    if (pin) items.push({kind: 'pin', id: pin._id, pin})
  }
  return items
}

export function latestStripItems(data: MapData, shown: MapData): StripItem[] {
  const dateOf = (iso?: string) => (iso ? new Date(iso).getTime() : null)
  const dated: {kind: 'pin' | 'track' | 'flight'; id: string; at: number | null}[] = [
    ...shown.flights.map((flight) => ({kind: 'flight' as const, id: flight._id, at: dateOf(flight.startedAt)})),
    ...shown.tracks.map((track) => ({kind: 'track' as const, id: track._id, at: dateOf(track.startedAt)})),
    ...stripPhotoPins(data, shown).map((pin) => ({kind: 'pin' as const, id: pin._id, at: dateOf(pin.at)})),
  ]
  dated.sort((a, b) => {
    if (a.at == null && b.at == null) return 0
    if (a.at == null) return 1
    if (b.at == null) return -1
    return b.at - a.at
  })
  const rows: ResultItem[] = dated.map((row) => ({
    kind: row.kind,
    id: row.id,
    title: '',
    label: '',
    date: undefined,
    photo: undefined,
    miles: null,
  }))
  return stripItemsForResults(data, shown, rows)
}