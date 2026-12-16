import {routeReplayTrack, type RouteActivity} from './flyover/replay-track'
import {simplifyRouteForDisplay, type LngLat} from './simplify-route'
import {lineCoordinates, type MapData, type TrackDoc} from './sanity/types'

/** Max cross-track error for paths embedded in the homepage map payload. */
export const MAP_PAYLOAD_PATH_TOLERANCE_M = 5

function stringifyPath(coords: LngLat[]): string {
  return JSON.stringify(simplifyRouteForDisplay(coords, MAP_PAYLOAD_PATH_TOLERANCE_M))
}

/** Replay / elevation / duration: same geometry as the homepage map before {@link tightenMapPayload}. */
export function trackReplayPathCoordinates(
  track: Pick<TrackDoc, 'route'> & {displayCoordinates?: string | null},
): LngLat[] {
  const raw = track.displayCoordinates ?? track.route.coordinates
  return lineCoordinates({coordinates: raw})
}

export function routeReplayDurationSeconds(coords: LngLat[], activity: RouteActivity | string | undefined): number {
  return routeReplayTrack(coords, activity)?.durationSeconds ?? 0
}

/** Shrink dense route/flight paths before they are serialized into the RSC payload (map drawing only). */
export function tightenMapPayload(data: MapData): MapData {
  return {
    ...data,
    tracks: data.tracks.map((track) => {
      const coords = lineCoordinates(track.route)
      if (coords.length < 2) return track
      return {
        ...track,
        route: {...track.route, coordinates: stringifyPath(coords)},
      }
    }),
    flights: data.flights.map((flight) => {
      const coords = lineCoordinates(flight.path)
      if (coords.length < 2) return flight
      return {
        ...flight,
        path: {...flight.path, coordinates: stringifyPath(coords)},
      }
    }),
  }
}

export function countPathPoints(data: MapData): {routes: number; flights: number} {
  let routes = 0
  let flights = 0
  for (const track of data.tracks) routes += lineCoordinates(track.route).length
  for (const flight of data.flights) flights += lineCoordinates(flight.path).length
  return {routes, flights}
}