import {LngLatBounds, type Map as MapLibreMap} from 'maplibre-gl'
import {pinViewPadding, shouldFlyToSelection, trackFitPadding} from '@/lib/map-focus'
import {fitBunchOnMap, type BunchMember} from '@/lib/map-bunch'
import {withoutFarAway} from '@/lib/line-badges'
import {lineCoordinates, type MapData, type SelectedItem} from '@/lib/sanity/types'
import {badgeLinesFor} from './map-layers'

export function selectionPoint(data: MapData, selected: SelectedItem): [number, number] | null {
  if (selected.kind === 'pin') {
    const pin = data.pins.find((item) => item._id === selected.id)
    return pin ? [pin.location.lng, pin.location.lat] : null
  }
  if (selected.lng != null && selected.lat != null) {
    return [selected.lng, selected.lat]
  }
  if (selected.kind === 'flight') {
    const flight = data.flights.find((item) => item._id === selected.id)
    if (!flight) return null
    return lineCoordinates(flight.path)[0] ?? null
  }
  const track = data.tracks.find((item) => item._id === selected.id)
  if (!track) return null
  return lineCoordinates(track.route)[0] ?? null
}

/** Room for the card strip along the bottom. */
const STRIP_PX = 176

/** Move to fit the flights and routes on the map (bar a few very far away), clear of the filters above and the cards below. */
export function fitLinesOnMap(map: MapLibreMap, data: MapData, topChromeInset: number) {
  const bounds = new LngLatBounds()
  const main = new Set(withoutFarAway(badgeLinesFor(data)).map((line) => line.id))
  for (const item of data.flights) {
    if (main.has(item._id)) for (const point of lineCoordinates(item.path)) bounds.extend(point)
  }
  for (const item of data.tracks) {
    if (main.has(item._id)) for (const point of lineCoordinates(item.route)) bounds.extend(point)
  }
  if (bounds.isEmpty()) return
  const wide = map.getContainer().clientWidth >= 768
  map.fitBounds(bounds, {
    // On a wide screen the map controls sit well to the side, so only the filter rows need room at the top.
    padding: wide
      ? {top: 140, bottom: STRIP_PX, left: 96, right: 96}
      : {top: topChromeInset + 32, bottom: STRIP_PX, left: 40, right: 40},
    // Padding left over from a replay or an opened photo is replaced, not added to (together they may leave no room).
    absolutePadding: true,
    maxZoom: 12,
    duration: 800,
  })
}

/**
 * Pins whose thumbnails overlap the one that was tapped (including that pin). Only direct
 * neighbours count, so a long chain of overlapping photos doesn't turn into one giant pile.
 */
export function openBunch(
  map: MapLibreMap,
  data: MapData,
  members: BunchMember[],
  onPile: (members: BunchMember[]) => void,
  panelHeight: number,
) {
  if (members.length > 1) {
    onPile(members)
    fitBunchOnMap(map, data, members, panelHeight)
    return true
  }
  return false
}

/** Bring a selected pin or track into view. Tapped tracks stay put; ones picked from a list or link fly to it. */
export function focusSelection(
  map: MapLibreMap,
  data: MapData,
  selected: SelectedItem,
  duration: number,
  panelHeight: number,
  desktopInsetLeft: number,
  topChromeInset: number,
) {
  if (!shouldFlyToSelection(selected)) return

  const mapHeight = map.getContainer().clientHeight
  if (selected.kind === 'track' || selected.kind === 'flight') {
    const line =
      selected.kind === 'track'
        ? data.tracks.find((item) => item._id === selected.id)?.route
        : data.flights.find((item) => item._id === selected.id)?.path
    if (!line) return
    const bounds = new LngLatBounds()
    for (const [lng, lat] of lineCoordinates(line)) bounds.extend([lng, lat])
    if (bounds.isEmpty()) return
    map.fitBounds(bounds, {
      padding: trackFitPadding(mapHeight, panelHeight, desktopInsetLeft, topChromeInset),
      absolutePadding: true,
      maxZoom: 13.6,
      duration,
    })
    return
  }
  const point = selectionPoint(data, selected)
  if (!point) return
  if (selected.kind === 'pin' && panelHeight <= 0) {
    map.easeTo({
      center: point,
      offset: [0, pinDrop(map)],
      zoom: clampZoom(map.getZoom(), 10.8, 13.2),
      duration,
    })
    return
  }
  map.easeTo({
    center: point,
    zoom: clampZoom(map.getZoom(), 10.8, 13.2),
    padding: pinViewPadding(panelHeight, desktopInsetLeft, topChromeInset),
    duration,
  })
}

function clampZoom(current: number, min: number, max: number) {
  return Math.min(max, Math.max(current, min))
}

export function flyDurationFor(selected: SelectedItem): number {
  if (selected.kind === 'pin') return 700
  if (selected.kind === 'track' || selected.kind === 'flight') return 900
  return 700
}

/** How far below the map centre a selected photo sits, leaving room for its card above it. */
export function pinDrop(map: MapLibreMap) {
  return Math.min(170, Math.round(map.getContainer().clientHeight * 0.24))
}
