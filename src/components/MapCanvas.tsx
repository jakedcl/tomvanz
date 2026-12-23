'use client'

import {useCallback, useEffect, useRef} from 'react'
import {createRoot, type Root} from 'react-dom/client'
import {LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, Popup} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/lib/maplibre-worker'
import {lineBoundsForItem, pinViewPadding, shouldFlyToSelection, trackFitPadding} from '@/lib/map-focus'
import {boundsFromCoords, prefetchReplayArea} from '@/lib/flyover/replay-map-ready'
import {mapMarkerThumbUrl} from '@/lib/sanity/image'
import {
  bunchNearPoint,
  fitBunchOnMap,
  overlappingPinBunch,
  type BunchMember,
} from '@/lib/map-bunch'
import {badgeLines, withoutFarAway, type BadgeLine} from '@/lib/line-badges'
import {renderLineBadges} from './line-badge-marker'
import {FLIGHT_PATH_COLOR} from '@/lib/flight-color'
import {droneRegistry, flightDroneColor} from '@/lib/pilot'
import {footRouteDashed, trackColor} from '@/lib/track-color'
import {domMarkerHeadingDeg} from '@/lib/flyover/craft-models'
import type {ReplayController, ReplayFrame} from '@/lib/flyover/replay-controller'
import {createFlyover, type FlyoverHandle} from './flyover/flyover-map'
import {nearestTrack, type TrackCandidate} from '@/lib/nearest-track'
import {PhotoMapPopupCard} from './InfoCard'
import {lineCoordinates, type MapData, SelectedItem} from '@/lib/sanity/types'
import type {StyleSpecification} from 'maplibre-gl'
import {applyThreeD, DEM_SOURCE_ID} from '@/lib/map-three-d'
import {viewportBoundsFromLngLat, type ViewportBounds} from '@/lib/map-viewport-strip'

const ESRI_ATTRIBUTION =
  'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'

const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'esri-world-imagery': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: ESRI_ATTRIBUTION,
    },
  },
  layers: [
    {
      id: 'esri-world-imagery',
      type: 'raster',
      source: 'esri-world-imagery',
    },
  ],
}

type Props = {
  data: MapData
  /** Full flight list for pilot labels on map popups (not pill-filtered). */
  flightsForPilot?: MapData['flights']
  threeD: boolean
  /** The person tilted the map by hand while 3D was off, so 3D should switch on. */
  onThreeDGesture: () => void
  selected: SelectedItem | null
  /** A pin to outline on the map without selecting it (the card being viewed in the pile strip). */
  highlightId: string | null
  onSelect: (item: SelectedItem | null) => void
  /** Overlapping photos and routes/flights at the same spot. */
  onPile: (members: BunchMember[]) => void
  /** Refit when the pile strip is showing (re-tap cluster). */
  pileMembers?: BunchMember[] | null
  /** Goes up by one each time the map should move to fit the flights and routes it shows. */
  fitLinesRequest?: number
  onMapError: () => void
  /** Height of the bottom detail panel so routes fit above it. */
  panelHeight?: number
  /** Desktop floating detail panel width + inset (424 when open). */
  desktopInsetLeft?: number
  /** The replay of the open flight or route: the marker and the follow camera come from it. */
  replay: ReplayController
  /** Asks for 3D mode on or off (the map puts it back how it was when a replay ends). */
  onRequestThreeD: (on: boolean) => void
  /** The person dragged the map (not a move the app made), e.g. to lower the phone sheet. */
  onUserPan?: () => void
  /** Floating search/chips height so popups and fits stay below them. */
  topChromeInset?: number
  /** Skip the map popup when the phone sheet already shows this photo. */
  suppressPinPopup?: boolean
  /** When false (desktop), zoom is driven from {@link onRegisterZoom} instead of MapLibre controls. */
  showNavigationZoom?: boolean
  onRegisterZoom?: (api: {zoomIn: () => void; zoomOut: () => void} | null) => void
  onRegisterAttribution?: (api: {toggle: () => void} | null) => void
  /** Current geographic bounds of the map view (for the bottom strip). */
  onViewportChange?: (bounds: ViewportBounds) => void
  /** Prepare tiles/terrain and chase camera before {@link ReplayController.play}. */
  onRegisterReplayPrepare?: (api: {prepare: () => Promise<void>} | null) => void
}

/** Marker for a photo that has no picture to show as a thumbnail. */
function pinSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" fill="#111" stroke="white" stroke-width="2"/></svg>`
}

function selectionPoint(data: MapData, selected: SelectedItem): [number, number] | null {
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

const badgeLinesCache = new WeakMap<MapData, BadgeLine[]>()

/** Measuring every path takes a moment, so it's done once per set of map data. */
function badgeLinesFor(data: MapData): BadgeLine[] {
  let lines = badgeLinesCache.get(data)
  if (!lines) {
    lines = badgeLines(data)
    badgeLinesCache.set(data, lines)
  }
  return lines
}

/** Room for the card strip along the bottom. */
const STRIP_PX = 176

/** Move to fit the flights and routes on the map (bar a few very far away), clear of the filters above and the cards below. */
function fitLinesOnMap(map: MapLibreMap, data: MapData, topChromeInset: number) {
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

/** A hand-made tilt past this many degrees counts as asking for 3D. */
const GESTURE_TILT_DEGREES = 6

/**
 * Pins whose thumbnails overlap the one that was tapped (including that pin). Only direct
 * neighbours count, so a long chain of overlapping photos doesn't turn into one giant pile.
 */
function openBunch(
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
function focusSelection(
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

function flyDurationFor(selected: SelectedItem): number {
  if (selected.kind === 'pin') return 700
  if (selected.kind === 'track' || selected.kind === 'flight') return 900
  return 700
}

/** How far below the map centre a selected photo sits, leaving room for its card above it. */
function pinDrop(map: MapLibreMap) {
  return Math.min(170, Math.round(map.getContainer().clientHeight * 0.24))
}

function hitLayerIds(map: MapLibreMap): string[] {
  return (map.getStyle()?.layers ?? [])
    .map((layer) => layer.id)
    .filter((id) => id.startsWith('track-hit-') || id.startsWith('flight-hit-'))
}

/** How far (pixels) from a click a line still counts as the one clicked: a finger is blunter than a mouse. */
function clickReach(): number {
  return window.matchMedia('(pointer: coarse)').matches ? 24 : 12
}

/**
 * Every route and flight line drawn near a point, as screen-pixel lines (topmost first), plus the floating flight
 * tube if one is near. The click then picks the nearest of them, wherever they overlap.
 */
function trackCandidatesNear(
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

function routeScrubMarkerEl(color: string, heading: number): HTMLDivElement {
  const el = document.createElement('div')
  el.style.width = '0'
  el.style.height = '0'
  el.style.pointerEvents = 'none'
  el.innerHTML = `<div style="position:relative;width:44px;height:44px;margin:-22px 0 0 -22px;transform:rotate(${heading}deg)">
    <div style="position:absolute;left:50%;top:0;width:0;height:0;margin-left:-11px;border-left:11px solid transparent;border-right:11px solid transparent;border-bottom:24px solid #141414"></div>
    <div style="position:absolute;left:50%;top:2px;width:0;height:0;margin-left:-9px;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:20px solid #fff"></div>
    <div style="position:absolute;left:50%;top:7px;width:0;height:0;margin-left:-7px;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:15px solid ${color}"></div>
    <div style="position:absolute;left:50%;top:20px;width:8px;height:12px;margin-left:-4px;background:#fff;border:2px solid #141414"></div>
    <div style="position:absolute;left:50%;top:22px;width:6px;height:8px;margin-left:-3px;background:${color}"></div>
  </div>`
  return el
}

function flightScrubMarkerEl(heading: number, color: string): HTMLDivElement {
  const el = document.createElement('div')
  el.style.width = '0'
  el.style.height = '0'
  el.style.pointerEvents = 'none'
  el.innerHTML = `<div style="position:relative;width:44px;height:44px;margin:-22px 0 0 -22px;transform:rotate(${heading}deg)">
    <div style="position:absolute;left:50%;top:4px;width:0;height:0;margin-left:-9px;border-left:9px solid transparent;border-right:9px solid transparent;border-bottom:22px solid color-mix(in srgb, ${color} 85%, transparent);filter:drop-shadow(0 1px 2px rgba(0,0,0,0.35))"></div>
    <div style="position:absolute;left:50%;top:20px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#fff;border:2px solid ${color}"></div>
  </div>`
  return el
}

export function MapCanvas({
  data,
  flightsForPilot,
  threeD,
  onThreeDGesture,
  selected,
  highlightId,
  onSelect,
  onPile,
  onMapError,
  panelHeight = 0,
  desktopInsetLeft = 0,
  pileMembers = null,
  fitLinesRequest = 0,
  replay,
  onRequestThreeD,
  onUserPan,
  topChromeInset = 0,
  suppressPinPopup = false,
  showNavigationZoom = true,
  onRegisterZoom,
  onRegisterAttribution,
  onViewportChange,
  onRegisterReplayPrepare,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markersRef = useRef<Map<string, Marker>>(new Map())
  const badgeMarkersRef = useRef<Map<string, Marker>>(new Map())
  /** The replay marker drawn as a plain page element, used only if the 3D layer can't be (no WebGL2, failed to load). */
  const fallbackMarkerRef = useRef<Marker | null>(null)
  const flyoverRef = useRef<FlyoverHandle | null>(null)
  const replayRef = useRef(replay)
  const onRequestThreeDRef = useRef(onRequestThreeD)
  const onUserPanRef = useRef(onUserPan)
  const onSelectRef = useRef(onSelect)
  const onPileRef = useRef(onPile)
  const onThreeDGestureRef = useRef(onThreeDGesture)
  const onViewportChangeRef = useRef(onViewportChange)
  const onRegisterReplayPrepareRef = useRef(onRegisterReplayPrepare)
  /** Set while 3D is being switched on by a tilt gesture, so the toggle doesn't also snap the camera. */
  const gestureEnabledRef = useRef(false)
  const activeIdRef = useRef<string | null>(null)
  /** True once the map's style has loaded; unlike map.loaded() it stays true while tiles download. */
  const readyRef = useRef(false)
  const selectedRef = useRef(selected)
  const onMapErrorRef = useRef(onMapError)
  const dataRef = useRef(data)
  const flightsForPilotRef = useRef(flightsForPilot ?? data.flights)
  const threeDRef = useRef(threeD)
  const panelHeightRef = useRef(panelHeight)
  const desktopInsetRef = useRef(desktopInsetLeft)
  const topChromeInsetRef = useRef(topChromeInset)

  useEffect(() => {
    panelHeightRef.current = panelHeight
    desktopInsetRef.current = desktopInsetLeft
    topChromeInsetRef.current = topChromeInset
  }, [panelHeight, desktopInsetLeft, topChromeInset])

  useEffect(() => {
    selectedRef.current = selected
    onSelectRef.current = onSelect
    onPileRef.current = onPile
    onThreeDGestureRef.current = onThreeDGesture
    onMapErrorRef.current = onMapError
    dataRef.current = data
    flightsForPilotRef.current = flightsForPilot ?? data.flights
    threeDRef.current = threeD
    replayRef.current = replay
    onRequestThreeDRef.current = onRequestThreeD
    onUserPanRef.current = onUserPan
    onViewportChangeRef.current = onViewportChange
    onRegisterReplayPrepareRef.current = onRegisterReplayPrepare
  }, [
    selected,
    onSelect,
    onPile,
    onThreeDGesture,
    onMapError,
    data,
    flightsForPilot,
    threeD,
    replay,
    onRequestThreeD,
    onUserPan,
    onViewportChange,
    onRegisterReplayPrepare,
  ])

  const pinCtx = (): PinRenderCtx => ({
    data: dataRef.current,
    onSelect: onSelectRef.current,
    onPile: onPileRef.current,
    getActiveId: () => activeIdRef.current,
    getSelectedId: () => (selectedRef.current?.kind === 'pin' ? selectedRef.current.id : null),
  })

  const drawBadges = useCallback(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    const open = selectedRef.current
    // The open flight or route is drawn as its own bold line, and a replay has the map to itself.
    const lines = replayRef.current.getState().visible
      ? []
      : badgeLinesFor(dataRef.current).filter((line) => !(open?.kind === line.kind && open.id === line.id))
    renderLineBadges(map, lines, badgeMarkersRef.current, {
      small: dataRef.current.pins.length > 0,
      onOpen: (members) => {
        const first = members[0]
        if (!first) return
        if (members.length === 1) onSelectRef.current({kind: first.kind, id: first.id, fly: true})
        // The map then moves to fit them (see the pileMembers effect).
        else onPileRef.current(members.map(({kind, id}) => ({kind, id})))
      },
    })
  }, [])

  const fallbackMarker = useCallback(
    (): {show: (frame: ReplayFrame) => void; hide: () => void} => ({
      show: (frame) => {
        const map = mapRef.current
        if (!map || !readyRef.current) return
        const registry = droneRegistry(dataRef.current.drones)
        const routeColor = trackColor(
          dataRef.current.tracks.find((t) => t._id === selectedRef.current?.id)?.activity ?? 'other',
        )
        const flight =
          frame.kind === 'flight'
            ? dataRef.current.flights.find((f) => f._id === selectedRef.current?.id)
            : undefined
        const flightColor = flight ? flightDroneColor(flight, registry) : FLIGHT_PATH_COLOR
        const color = frame.kind === 'route' ? routeColor : flightColor
        const heading = domMarkerHeadingDeg(frame.course)
        const el =
          frame.kind === 'flight' ? flightScrubMarkerEl(heading, flightColor) : routeScrubMarkerEl(color, heading)
        if (!fallbackMarkerRef.current) {
          fallbackMarkerRef.current = new Marker({element: el, anchor: 'center'}).setLngLat([frame.lng, frame.lat]).addTo(map)
          return
        }
        fallbackMarkerRef.current.setLngLat([frame.lng, frame.lat])
        fallbackMarkerRef.current.getElement().innerHTML = el.innerHTML
      },
      hide: () => {
        fallbackMarkerRef.current?.remove()
        fallbackMarkerRef.current = null
      },
    }),
    [],
  )

  useEffect(() => {
    fallbackMarkerRef.current?.remove()
    fallbackMarkerRef.current = null
  }, [selected?.id, selected?.kind])

  useEffect(() => {
    const node = rootRef.current
    if (!node) return

    let map: MapLibreMap
    try {
      map = new MapLibreMap({
        container: node,
        style: STYLE,
        bounds: HOME_VIEW,
        attributionControl: {compact: true},
      })
    } catch {
      onMapErrorRef.current()
      return
    }

    mapRef.current = map
    const reportViewport = () => {
      if (!readyRef.current) return
      onViewportChangeRef.current?.(viewportBoundsFromLngLat(map.getBounds()))
    }
    if (showNavigationZoom) {
      map.addControl(new NavigationControl({showCompass: false}), 'bottom-right')
    }
    onRegisterZoom?.({
      zoomIn: () => map.zoomIn({duration: 280}),
      zoomOut: () => map.zoomOut({duration: 280}),
    })
    onRegisterAttribution?.({
      toggle: () => {
        const button = node.querySelector('.maplibregl-ctrl-attrib-button') as HTMLElement | null
        button?.click()
      },
    })
    map.on('error', (event) => {
      // A tile that fails to download (imagery or elevation) is usually a passing hiccup at the
      // tile server. MapLibre just leaves a gap and retries, so it must not take down the map.
      const {sourceId, tile} = event as {sourceId?: string; tile?: unknown}
      if (sourceId === DEM_SOURCE_ID || sourceId || tile) return
      onMapErrorRef.current()
    })
    map.on('click', (event) => {
      // Where lines overlap, the click means the one whose line passes nearest it (a floating flight tube counts too).
      const reach = clickReach()
      const hit = nearestTrack(
        event.point,
        trackCandidatesNear(map, dataRef.current, event.point, reach, flyoverRef.current),
        reach,
      )
      if (hit) {
        const primary: BunchMember = {kind: hit.kind, id: hit.id}
        const bunch = bunchNearPoint(map, dataRef.current, event.lngLat.lng, event.lngLat.lat, primary)
        if (openBunch(map, dataRef.current, bunch, onPileRef.current, panelHeightRef.current)) return
        onSelectRef.current({kind: hit.kind, id: hit.id, lng: event.lngLat.lng, lat: event.lngLat.lat, fly: true})
        return
      }
      onSelectRef.current(null)
    })
    map.on('mousemove', (event) => {
      if (flyoverRef.current?.pickFlight(event.point.x, event.point.y)) {
        map.getCanvas().style.cursor = 'pointer'
        return
      }
      const layers = hitLayerIds(map)
      if (!layers.length) {
        map.getCanvas().style.cursor = ''
        return
      }
      const hovering = map.queryRenderedFeatures(event.point, {layers}).length > 0
      map.getCanvas().style.cursor = hovering ? 'pointer' : ''
    })
    map.on('load', () => {
      readyRef.current = true
      flyoverRef.current = createFlyover(map, {
        getData: () => dataRef.current,
        getSelected: () => selectedRef.current,
        isThreeD: () => threeDRef.current,
        replay: replayRef.current,
        requestThreeD: (on) => onRequestThreeDRef.current(on),
        syncBrowseMode: () => {
          // Already as the 2D/3D switch says: moving the camera now would only cancel the zoom to what was just opened.
          const flat = !map.getTerrain() && map.getPitch() < 0.5 && Math.abs(map.getBearing()) < 0.5
          const tilted = Boolean(map.getTerrain()) && map.getPitch() > 20
          if (threeDRef.current ? tilted : flat) return
          applyThreeD(map, threeDRef.current, {
            tilt: true,
            preserveBearing: false,
            animatePitch: true,
          })
          flyoverRef.current?.sync()
        },
        getBottomInset: () => panelHeightRef.current,
        getTopChromeInset: () => topChromeInsetRef.current,
        getDesktopInsetLeft: () => desktopInsetRef.current,
        fallbackMarker: fallbackMarker(),
      })
      // The first draw fits everything in view; later redraws (search, filters) leave the camera alone.
      syncMap(map, dataRef.current, pinCtx(), markersRef, true)
      drawBadges()
      if (selectedRef.current) {
        focusSelection(
          map,
          dataRef.current,
          selectedRef.current,
          0,
          panelHeightRef.current,
          desktopInsetRef.current,
          topChromeInsetRef.current,
        )
      }
      if (threeDRef.current) applyThreeD(map, true, {tilt: true})
      // Start with the credits collapsed to a small (i) button; they still open on tap.
      const attrib = node.querySelector('.maplibregl-ctrl-attrib')
      attrib?.classList.remove('maplibregl-compact-show')
      attrib?.removeAttribute('open')
      reportViewport()
      onRegisterReplayPrepareRef.current?.({
        prepare: async () => {
          if (!readyRef.current) return
          const reduced =
            typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          const selected = selectedRef.current
          const mapData = dataRef.current
          if (selected && (selected.kind === 'flight' || selected.kind === 'track')) {
            const coords = lineBoundsForItem(mapData, selected)
            const bounds = coords ? boundsFromCoords(coords) : null
            if (bounds) {
              const mapHeight = map.getContainer().clientHeight
              await prefetchReplayArea(map, bounds, {
                instant: reduced,
                padding: trackFitPadding(
                  mapHeight,
                  panelHeightRef.current,
                  desktopInsetRef.current,
                  topChromeInsetRef.current,
                ),
              })
            }
          }
          if (threeDRef.current && !map.getTerrain()) {
            applyThreeD(map, true, {tilt: false, animatePitch: false})
          }
          await flyoverRef.current?.prepareReplay({instant: reduced})
        },
      })
    })
    let badgeZoom = map.getZoom()
    map.on('zoom', () => {
      // Often enough that badges join and split smoothly, without regrouping on every frame.
      if (Math.abs(map.getZoom() - badgeZoom) < 0.2) return
      badgeZoom = map.getZoom()
      drawBadges()
    })
    map.on('moveend', () => {
      renderPins(map, pinCtx(), markersRef, false)
      drawBadges()
      reportViewport()
    })
    // A drag with a hand (not a move the app made) means the person is looking around.
    map.on('dragstart', (event) => {
      if (event.originalEvent) onUserPanRef.current?.()
    })
    // The map's box changes size when the sidebar opens or closes: keep it filling the box.
    const resizeObserver = new ResizeObserver(() => map.resize())
    resizeObserver.observe(node)
    // Tilting the map by hand (right-click or Ctrl drag, two-finger tilt) is asking for 3D.
    // Only gestures count: programmatic moves have no originalEvent.
    map.on('pitch', (event) => {
      if (!event.originalEvent || threeDRef.current || gestureEnabledRef.current) return
      if (map.getPitch() < GESTURE_TILT_DEGREES) return
      gestureEnabledRef.current = true
      onThreeDGestureRef.current()
    })

    return () => {
      onRegisterZoom?.(null)
      onRegisterAttribution?.(null)
      onRegisterReplayPrepareRef.current?.(null)
      resizeObserver.disconnect()
      flyoverRef.current?.dispose()
      flyoverRef.current = null
      markersRef.current.forEach((marker) => marker.remove())
      markersRef.current = new Map()
      badgeMarkersRef.current.forEach((marker) => marker.remove())
      badgeMarkersRef.current = new Map()
      readyRef.current = false
      map.remove()
      mapRef.current = null
    }
  }, [drawBadges, fallbackMarker, onRegisterAttribution, onRegisterZoom, showNavigationZoom])

  const firstThreeD = useRef(true)
  useEffect(() => {
    if (firstThreeD.current) {
      firstThreeD.current = false
      return
    }
    const map = mapRef.current
    if (!map || !readyRef.current) return
    // A replay flies the camera to its own angle, so the preset tilt would only fight it.
    const replay = replayRef.current.getState()
    const inFlyover = replay.hasTrack && replay.visible
  const tilt = !gestureEnabledRef.current && !replay.playing && !inFlyover
    gestureEnabledRef.current = false
    const preserveBearing = inFlyover && replay.following
    const animatePitch = !(inFlyover && replay.following)
    applyThreeD(map, threeD, {tilt, preserveBearing, animatePitch})
    flyoverRef.current?.sync()
  }, [threeD])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    syncMap(map, data, pinCtx(), markersRef, false)
    flyoverRef.current?.sync()
  }, [data])

  useEffect(() => {
    drawBadges()
  }, [selected, data, drawBadges])

  useEffect(() => replay.subscribeState(drawBadges), [replay, drawBadges])

  const fittedRequestRef = useRef(fitLinesRequest)
  useEffect(() => {
    if (fittedRequestRef.current === fitLinesRequest) return
    fittedRequestRef.current = fitLinesRequest
    const map = mapRef.current
    if (!map || !readyRef.current || selectedRef.current) return
    fitLinesOnMap(map, data, topChromeInsetRef.current)
  }, [fitLinesRequest, data])

  useEffect(() => {
    activeIdRef.current = selected?.kind === 'pin' ? selected.id : highlightId
    // The photo whose popup is open steps aside (the popup points at its spot instead); every other photo stays.
    const openPhotoId = selected?.kind === 'pin' ? selected.id : null
    markersRef.current.forEach((marker) => {
      const el = marker.getElement()
      el.dataset.active = el.dataset.id === activeIdRef.current ? 'true' : 'false'
      el.dataset.selected = el.dataset.id === openPhotoId ? 'true' : 'false'
    })
  }, [selected, highlightId, data])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current) return
    const style = map.getStyle()
    for (const layer of style?.layers ?? []) {
      if (layer.id.startsWith('track-line-')) {
        const id = layer.id.slice('track-line-'.length)
        const on = selected?.kind === 'track' && selected.id === id
        map.setPaintProperty(layer.id, 'line-width', on ? 4.5 : 2.5)
      }
      if (layer.id.startsWith('flight-line-')) {
        const id = layer.id.slice('flight-line-'.length)
        const on = selected?.kind === 'flight' && selected.id === id
        map.setPaintProperty(layer.id, 'line-width', on ? 4.5 : 2.5)
      }
    }
    flyoverRef.current?.sync()
  }, [selected, data])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current || !selected) return
    const replayState = replayRef.current.getState()
    if (replayState.playing || replayState.visible) return
    focusSelection(map, data, selected, flyDurationFor(selected), panelHeight, desktopInsetLeft, topChromeInset)
  }, [selected, data, panelHeight, desktopInsetLeft, topChromeInset])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !readyRef.current || !pileMembers || pileMembers.length < 2) return
    fitBunchOnMap(map, data, pileMembers, panelHeight, topChromeInsetRef.current)
  }, [pileMembers, data, panelHeight])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selected || selected.kind !== 'pin' || suppressPinPopup) return
    const lngLat = selectionPoint(data, selected)
    if (!lngLat) return

    const node = document.createElement('div')
    node.style.setProperty(
      '--card-max',
      `${Math.max(220, Math.round(map.getContainer().clientHeight / 2 + pinDrop(map) - 56))}px`,
    )
    const root: Root = createRoot(node)
    root.render(
      <PhotoMapPopupCard
        data={data}
        flightsForPilot={flightsForPilotRef.current}
        selected={selected}
        onClose={() => onSelectRef.current(null)}
        onOpenItem={(item) => onSelectRef.current(item)}
      />,
    )

    const popup = new Popup({
      closeButton: false,
      closeOnClick: false,
      // The pointer's tip is right on the photo's spot.
      offset: 0,
      maxWidth: 'none',
      className: 'tv-popup',
      anchor: 'bottom',
      focusAfterOpen: false,
    })
      .setLngLat(lngLat)
      .setDOMContent(node)
      .addTo(map)

    const content = popup.getElement().querySelector<HTMLElement>('.maplibregl-popup-content')
    const keepOnScreen = () => {
      if (!content) return
      content.style.translate = '0px 0px'
      const card = content.getBoundingClientRect()
      const view = map.getContainer().getBoundingClientRect()
      const margin = 12
      const topLimit = view.top + topChromeInset + margin
      let dx = 0
      let dy = 0
      if (card.left < view.left + margin) dx = view.left + margin - card.left
      else if (card.right > view.right - margin) dx = view.right - margin - card.right
      if (card.top < topLimit) dy = topLimit - card.top
      content.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px`
    }
    const popupEl = popup.getElement()
    const canvasContainer = map.getCanvasContainer()
    const passWheelToMap = (event: WheelEvent) => {
      const cardEl = popupEl.querySelector('article')
      if (cardEl && cardEl.scrollHeight > cardEl.clientHeight + 1) {
        const atTop = cardEl.scrollTop <= 0
        const atBottom = cardEl.scrollTop + cardEl.clientHeight >= cardEl.scrollHeight - 1
        if (event.deltaY < 0 ? !atTop : !atBottom) return
      }
      event.preventDefault()
      canvasContainer.dispatchEvent(
        new WheelEvent('wheel', {
          bubbles: true,
          cancelable: true,
          clientX: event.clientX,
          clientY: event.clientY,
          deltaX: event.deltaX,
          deltaY: event.deltaY,
          deltaZ: event.deltaZ,
          deltaMode: event.deltaMode,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
          metaKey: event.metaKey,
        }),
      )
    }
    popupEl.addEventListener('wheel', passWheelToMap, {passive: false})

    map.on('move', keepOnScreen)
    const resizeWatcher = new ResizeObserver(keepOnScreen)
    resizeWatcher.observe(node)
    requestAnimationFrame(keepOnScreen)

    return () => {
      map.off('move', keepOnScreen)
      popupEl.removeEventListener('wheel', passWheelToMap)
      resizeWatcher.disconnect()
      popup.remove()
      queueMicrotask(() => root.unmount())
    }
  }, [selected, data, suppressPinPopup, topChromeInset])

  return <div ref={rootRef} className="isolate h-full w-full" />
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

/** Where the map opens: the eastern US, Florida to Quebec (`[[west, south], [east, north]]`). */
const HOME_VIEW: [[number, number], [number, number]] = [
  [-88.1, 25],
  [-69.4, 48.1],
]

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

function syncMap(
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
        'line-dasharray': footRouteDashed(track.activity) ? [2, 1.4] : [1, 0],
      },
    })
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

type PinRenderCtx = {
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
function renderPins(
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
