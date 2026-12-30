import {LngLatBounds, Marker, type Map as MapLibreMap} from 'maplibre-gl'
import {mapMarkerThumbUrl} from '@/lib/sanity/image'
import {
  bunchNearPoint,
  fitBunchOnMap,
  overlappingPinBunch,
  type BunchMember,
} from '@/lib/map-bunch'
import {badgeLines, type BadgeLine} from '@/lib/line-badges'
import {droneRegistry, flightDroneColor} from '@/lib/pilot'
import {footRouteDashed, trackColor} from '@/lib/track-color'
import {lineCoordinates, type MapData, type SelectedItem} from '@/lib/sanity/types'
import {HOME_VIEW} from './map-style'
import {applyLineLayerTransitions} from './map-selection-dim'

/** Marker for a photo that has no picture to show as a thumbnail. */
function pinSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" fill="#111" stroke="white" stroke-width="2"/></svg>`
}

const badgeLinesCache = new WeakMap<MapData, BadgeLine[]>()

/** Measuring every path takes a moment, so it's done once per set of map data. */
export function badgeLinesFor(data: MapData): BadgeLine[] {
  let lines = badgeLinesCache.get(data)
  if (!lines) {
    lines = badgeLines(data)
    badgeLinesCache.set(data, lines)
  }
  return lines
}

function clearTrackLayers(map: MapLibreMap) {
  const style = map.getStyle()
  if (!style?.layers) return
  for (const layer of [...style.layers]) {
    if (
      layer.id.startsWith('track-line-') ||
      layer.id.startsWith('track-casing-') ||
      layer.id.startsWith('track-hit-') ||
      layer.id.startsWith('flight-line-') ||
      layer.id.startsWith('flight-casing-') ||
      layer.id.startsWith('flight-hit-')
    ) {
      if (map.getLayer(layer.id)) map.removeLayer(layer.id)
    }
  }
  const sources = style.sources ? Object.keys(style.sources) : []
  for (const id of sources) {
    if (id.startsWith('track-src-') || id.startsWith('flight-src-')) {
      if (map.getSource(id)) map.removeSource(id)
    }
  }
}

/**
 * The area the map may be panned to: the view that shows everything on the map, plus a generous margin on
 * every side, so you can look around and zoom out a little but can't drift off into empty ocean or desert.
 * It's built from the actual view (not just the photos' coordinates) so it always fits the screen shape.
 */
function limitBounds(view: LngLatBounds): [[number, number], [number, number]] {
  const sw = view.getSouthWest()
  const ne = view.getNorthEast()
  const latMargin = Math.max((ne.lat - sw.lat) * 0.75, 4)
  const lngMargin = Math.max((ne.lng - sw.lng) * 0.75, 6)
  return [
    [Math.max(-180, sw.lng - lngMargin), Math.max(-85, sw.lat - latMargin)],
    [Math.min(180, ne.lng + lngMargin), Math.min(85, ne.lat + latMargin)],
  ]
}

export function syncMap(
  map: MapLibreMap,
  data: MapData,
  ctx: PinRenderCtx,
  markersRef: {current: Map<string, Marker>},
  /** Set the pan limits from the data and open on HOME_VIEW. Only the very first draw does; redraws never move the view. */
  fitToData: boolean,
) {
  clearTrackLayers(map)

  const bounds = new LngLatBounds()
  let hasPoint = false

  for (const track of data.tracks) {
    const coords = lineCoordinates(track.route)
    if (coords.length < 2) continue
    const color = trackColor(track.activity)
    const sourceId = `track-src-${track._id}`
    const layerId = `track-line-${track._id}`
    const hitId = `track-hit-${track._id}`
    map.addSource(sourceId, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {id: track._id},
        geometry: {type: 'LineString', coordinates: coords},
      },
    })
    const casingId = `track-casing-${track._id}`
    map.addLayer({
      id: casingId,
      type: 'line',
      source: sourceId,
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {
        'line-color': '#ffffff',
        'line-width': 6,
        'line-opacity': 0.88,
      },
    })
    map.addLayer({
      id: hitId,
      type: 'line',
      source: sourceId,
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {
        'line-color': color,
        'line-width': 18,
        'line-opacity': 0,
      },
    })
    map.addLayer({
      id: layerId,
      type: 'line',
      source: sourceId,
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {
        'line-color': color,
        'line-width': 2.5,
        'line-opacity': 1,
        'line-dasharray': footRouteDashed(track.activity) ? [2, 1.4] : [1, 0],
      },
    })
    applyLineLayerTransitions(map, casingId)
    applyLineLayerTransitions(map, layerId)
    for (const [lng, lat] of coords) {
      bounds.extend([lng, lat])
      hasPoint = true
    }
  }

  const registry = droneRegistry(data.drones)
  for (const flight of data.flights) {
    const coords = lineCoordinates(flight.path)
    if (coords.length < 2) continue
    const color = flightDroneColor(flight, registry)
    const sourceId = `flight-src-${flight._id}`
    const layerId = `flight-line-${flight._id}`
    const hitId = `flight-hit-${flight._id}`
    map.addSource(sourceId, {
      type: 'geojson',
      data: {
        type: 'Feature',
        properties: {id: flight._id},
        geometry: {type: 'LineString', coordinates: coords},
      },
    })
    const casingId = `flight-casing-${flight._id}`
    map.addLayer({
      id: casingId,
      type: 'line',
      source: sourceId,
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {
        'line-color': '#2a2218',
        'line-width': 5,
        'line-opacity': 1,
      },
    })
    map.addLayer({
      id: hitId,
      type: 'line',
      source: sourceId,
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {
        'line-color': color,
        'line-width': 18,
        'line-opacity': 0,
      },
    })
    map.addLayer({
      id: layerId,
      type: 'line',
      source: sourceId,
      layout: {'line-join': 'round', 'line-cap': 'round'},
      paint: {
        'line-color': color,
        'line-width': 3,
        'line-opacity': 1,
      },
    })
    applyLineLayerTransitions(map, casingId)
    applyLineLayerTransitions(map, layerId)
    for (const [lng, lat] of coords) {
      bounds.extend([lng, lat])
      hasPoint = true
    }
  }

  for (const pin of data.pins) {
    bounds.extend([pin.location.lng, pin.location.lat])
    hasPoint = true
  }

  if (fitToData) {
    if (hasPoint) {
      bounds.extend(HOME_VIEW[0]).extend(HOME_VIEW[1])
      map.fitBounds(bounds, {padding: 72, maxZoom: 12, duration: 0})
      map.setMaxBounds(limitBounds(map.getBounds()))
      map.fitBounds(HOME_VIEW, {duration: 0})
    } else {
      map.setMaxBounds(null)
      map.jumpTo({center: [0, 20], zoom: 1.4})
    }
  }
  renderPins(map, ctx, markersRef, true)
}

export type PinRenderCtx = {
  data: MapData
  onSelect: (item: SelectedItem | null) => void
  onPile: (members: BunchMember[]) => void
  getActiveId: () => string | null
  /** The photo whose popup is open (its thumbnail steps aside). */
  getSelectedId: () => string | null
}

/**
 * Draws a thumbnail marker for every pin in (or near) the current view, and drops the rest.
 * Keeps the page light however many photos there are; the look and stacking are unchanged.
 */
export function renderPins(
  map: MapLibreMap,
  ctx: PinRenderCtx,
  markersRef: {current: Map<string, Marker>},
  force: boolean,
) {
  if (force) {
    markersRef.current.forEach((marker) => marker.remove())
    markersRef.current = new Map()
  }
  const view = map.getBounds()
  const padLng = (view.getEast() - view.getWest()) * 0.25
  const padLat = (view.getNorth() - view.getSouth()) * 0.25
  const west = view.getWest() - padLng
  const east = view.getEast() + padLng
  const south = view.getSouth() - padLat
  const north = view.getNorth() + padLat

  const wanted = new Set<string>()
  ctx.data.pins.forEach((pin, index) => {
    const {lng, lat} = pin.location
    if (lng < west || lng > east || lat < south || lat > north) return
    wanted.add(pin._id)
    if (markersRef.current.has(pin._id)) return

    const thumb = pin.photo?.asset ? mapMarkerThumbUrl(pin.photo) : ''
    const el = document.createElement('button')
    el.type = 'button'
    el.dataset.kind = 'pin'
    el.dataset.id = pin._id
    el.dataset.active = ctx.getActiveId() === pin._id ? 'true' : 'false'
    el.dataset.selected = ctx.getSelectedId() === pin._id ? 'true' : 'false'
    el.setAttribute('aria-label', pin.title?.trim() || 'Photo')
    // Later pins sit on top, exactly as when every marker was added in order.
    el.style.zIndex = String(index)
    // The button only positions the marker; the visible photo sits in an inner layer so the
    // active photo can scale up without MapLibre's position transform being scaled with it.
    const inner = document.createElement('span')
    inner.className = 'tv-pin'
    el.style.padding = '0'
    el.style.border = '0'
    el.style.background = 'transparent'
    if (thumb) {
      el.style.width = '28px'
      el.style.height = '28px'
      inner.style.width = '100%'
      inner.style.height = '100%'
      inner.style.boxSizing = 'border-box'
      inner.style.border = '1px solid white'
      inner.style.borderRadius = '2px'
      inner.style.boxShadow = '0 1px 4px rgba(0,0,0,0.28)'
      inner.style.backgroundImage = `url(${thumb})`
      inner.style.backgroundSize = 'cover'
      inner.style.backgroundPosition = 'center'
      inner.style.backgroundColor = '#111'
    } else {
      inner.innerHTML = pinSvg()
      el.style.lineHeight = '0'
    }
    el.appendChild(inner)
    el.style.cursor = 'pointer'
    el.addEventListener('click', (event) => {
      event.stopPropagation()
      const pinGroup = overlappingPinBunch(map, ctx.data.pins, pin)
      const members = bunchNearPoint(map, ctx.data, pin.location.lng, pin.location.lat, {
        kind: 'pin',
        id: pin._id,
      })
      if (members.length > 1) {
        const pinFirst = [
          {kind: 'pin' as const, id: pin._id},
          ...members.filter((m) => m.id !== pin._id),
        ]
        ctx.onPile(pinFirst)
        fitBunchOnMap(map, ctx.data, pinFirst, 0)
        void pinGroup
        return
      }
      ctx.onSelect({kind: 'pin', id: pin._id})
    })
    markersRef.current.set(
      pin._id,
      new Marker({element: el, anchor: 'center'}).setLngLat([lng, lat]).addTo(map),
    )
  })

  markersRef.current.forEach((marker, id) => {
    if (wanted.has(id)) return
    marker.remove()
    markersRef.current.delete(id)
  })
}
