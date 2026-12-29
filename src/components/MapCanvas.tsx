'use client'

import {useCallback, useEffect, useRef} from 'react'
import {createRoot, type Root} from 'react-dom/client'
import {Map as MapLibreMap, Marker, NavigationControl, Popup} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/lib/maplibre-worker'
import {lineBoundsForItem, trackFitPadding} from '@/lib/map-focus'
import {boundsFromCoords, prefetchReplayArea} from '@/lib/flyover/replay-map-ready'
import {
  bunchNearPoint,
  fitBunchOnMap,
  type BunchMember,
} from '@/lib/map-bunch'
import {renderLineBadges} from './line-badge-marker'
import {FLIGHT_PATH_COLOR} from '@/lib/flight-color'
import {droneRegistry, flightDroneColor} from '@/lib/pilot'
import {trackColor} from '@/lib/track-color'
import {domMarkerHeadingDeg} from '@/lib/flyover/craft-models'
import type {ReplayController, ReplayFrame} from '@/lib/flyover/replay-controller'
import {createFlyover, type FlyoverHandle} from './flyover/flyover-map'
import {nearestTrack} from '@/lib/nearest-track'
import {PhotoMapPopupCard} from './InfoCard'
import {type MapData, SelectedItem} from '@/lib/sanity/types'
import {applyThreeD, DEM_SOURCE_ID} from '@/lib/map-three-d'
import {viewportBoundsFromLngLat, type ViewportBounds} from '@/lib/map-viewport-strip'
import {STYLE, HOME_VIEW} from './map-canvas/map-style'
import {
  selectionPoint,
  fitLinesOnMap,
  openBunch,
  focusSelection,
  flyDurationFor,
  pinDrop,
} from './map-canvas/map-focus-helpers'
import {hitLayerIds, clickReach, trackCandidatesNear} from './map-canvas/map-hit-test'
import {badgeLinesFor, syncMap, renderPins, type PinRenderCtx} from './map-canvas/map-layers'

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

/** A hand-made tilt past this many degrees counts as asking for 3D. */
const GESTURE_TILT_DEGREES = 6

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
