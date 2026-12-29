import type {Map as MapLibreMap} from 'maplibre-gl'
import type {FlyoverHandle} from '../flyover/flyover-map'
import type {TrackCandidate} from '@/lib/nearest-track'
import {lineCoordinates, type MapData} from '@/lib/sanity/types'

export function hitLayerIds(map: MapLibreMap): string[] {
  return (map.getStyle()?.layers ?? [])
    .map((layer) => layer.id)
    .filter((id) => id.startsWith('track-hit-') || id.startsWith('flight-hit-'))
}

/** How far (pixels) from a click a line still counts as the one clicked: a finger is blunter than a mouse. */
export function clickReach(): number {
  return window.matchMedia('(pointer: coarse)').matches ? 24 : 12
}

/**
 * Every route and flight line drawn near a point, as screen-pixel lines (topmost first), plus the floating flight
 * tube if one is near. The click then picks the nearest of them, wherever they overlap.
 */
export function trackCandidatesNear(
  map: MapLibreMap,
  data: MapData,
  point: {x: number; y: number},
  reach: number,
  tubePick: FlyoverHandle | null,
): TrackCandidate[] {
  const candidates: TrackCandidate[] = []
  const seen = new Set<string>()
  const tube = tubePick?.pickFlight(point.x, point.y, reach)
  // A floating tube is drawn above the ground lines.
  if (tube) {
    seen.add(`flight:${tube.id}`)
    candidates.push({kind: 'flight', id: tube.id, distance: tube.distance, order: -1})
  }
  const layers = hitLayerIds(map)
  if (layers.length === 0) return candidates
  const features = map.queryRenderedFeatures(
    [
      [point.x - reach, point.y - reach],
      [point.x + reach, point.y + reach],
    ],
    {layers},
  )
  features.forEach((feature, index) => {
    const id = feature.properties?.id
    if (typeof id !== 'string' || !id) return
    const kind = feature.layer?.id.startsWith('flight-hit-') ? 'flight' : 'track'
    if (seen.has(`${kind}:${id}`)) return
    seen.add(`${kind}:${id}`)
    const source =
      kind === 'flight' ? data.flights.find((item) => item._id === id)?.path : data.tracks.find((item) => item._id === id)?.route
    const line = lineCoordinates(source).map(([lng, lat]) => map.project([lng, lat]))
    if (line.length === 0) return
    candidates.push({kind, id, line, order: index})
  })
  return candidates
}
