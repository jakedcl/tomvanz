import {lineCoordinates, type MapData} from './sanity/types'
import type {ResultItem} from './map-filters'
import {stripItemsForResults, type StripItem} from './map-chip-filters'

export type ViewportBounds = {
  west: number
  east: number
  south: number
  north: number
}

export function viewportBoundsFromLngLat(bounds: {
  getWest: () => number
  getEast: () => number
  getSouth: () => number
  getNorth: () => number
}): ViewportBounds {
  return {
    west: bounds.getWest(),
    east: bounds.getEast(),
    south: bounds.getSouth(),
    north: bounds.getNorth(),
  }
}

export function pointInViewport(lng: number, lat: number, view: ViewportBounds): boolean {
  return lng >= view.west && lng <= view.east && lat >= view.south && lat <= view.north
}

/** True when any point is inside the view or the path's bounding box overlaps the view. */
export function lineIntersectsViewport(coords: [number, number][], view: ViewportBounds): boolean {
  if (coords.length === 0) return false
  let minLng = Infinity
  let maxLng = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity
  for (const [lng, lat] of coords) {
    if (pointInViewport(lng, lat, view)) return true
    minLng = Math.min(minLng, lng)
    maxLng = Math.max(maxLng, lng)
    minLat = Math.min(minLat, lat)
    maxLat = Math.max(maxLat, lat)
  }
  return !(maxLng < view.west || minLng > view.east || maxLat < view.south || minLat > view.north)
}

export function resultItemInViewport(data: MapData, item: ResultItem, view: ViewportBounds): boolean {
  if (item.kind === 'pin') {
    const pin = data.pins.find((p) => p._id === item.id)
    return pin ? pointInViewport(pin.location.lng, pin.location.lat, view) : false
  }
  if (item.kind === 'track') {
    const track = data.tracks.find((t) => t._id === item.id)
    return track ? lineIntersectsViewport(lineCoordinates(track.route), view) : false
  }
  const flight = data.flights.find((f) => f._id === item.id)
  return flight ? lineIntersectsViewport(lineCoordinates(flight.path), view) : false
}

/**
 * Items for the bottom strip: same order and membership rules as the results list, but only rows that
 * intersect the current map view (routes and flights without photos still get route-art cards).
 */
export function viewportStripItems(
  allData: MapData,
  shown: MapData,
  view: ViewportBounds,
  orderedResults: ResultItem[],
): StripItem[] {
  const inView = orderedResults.filter((row) => resultItemInViewport(allData, row, view))
  return stripItemsForResults(allData, shown, inView)
}