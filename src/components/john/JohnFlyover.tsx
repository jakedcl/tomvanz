'use client'

import {useCallback, useEffect, useRef, useState} from 'react'
import {addProtocol, LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, removeProtocol} from 'maplibre-gl'
import type {GeoJSONSource, StyleSpecification} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/lib/maplibre-worker'
import {CameraFollower} from '@/lib/flyover/camera-follow'
import {sampleReplay, type ReplayPoint, type ReplayTrack} from '@/lib/flyover/replay-track'
import {distanceMeters} from '@/lib/flyover/replay-track'
import {easeToward} from '@/lib/flyover/camera-follow'
import {cameraCourseWindow, carCourseWindow, courseOver} from '@/lib/john/course'
import {Prefetcher} from '@/lib/john/prefetcher'
import {ELEVATION_TEMPLATE, IMAGERY_TEMPLATE, loadTile, TILE_PROTOCOL} from '@/lib/john/tile-store'
import {levelsForZoom, positionsAhead, tileUrls} from '@/lib/john/tiles-ahead'
import type {CarLayer} from './car-layer'
import {
  ensureFinaleRouteLayers,
  hideFinaleRouteLayers,
  JOHN_FIT_PADDING,
  setDriveProgressVisible,
  setImageryDimmed,
} from './finale-layers'
import {CAR_FINALE_FADE_MS, finalePinsRevealed, shouldEnterFinale, shouldShowRecenterButton, visibleStopsAtDistance} from '@/lib/john/finale'
import {buildJohnStops, type JohnStop} from '@/lib/john/stops'
import {johnFollowView, JOHN_DEFAULT_SPEED} from '@/lib/john/follow-view'
import {applyThreeD} from '@/lib/map-three-d'
import {ThreeDButton} from '@/components/ThreeDButton'

const TRIP_MOVING_SECONDS = 17 * 3600 + 56 * 60
/** Replay speed (x real time) and how high the camera floats at it: the faster it goes, the higher and wider. */
const SPEEDS = [60, 150, 600, 1200, 4800] as const
const DEFAULT_SPEED = JOHN_DEFAULT_SPEED
/** How far ahead of the car (seconds of real time) the tiles are fetched. */
const AHEAD_SECONDS = 25
/** The car is sized as if the camera were this many zoom levels closer than it is. */
const PRESET_ZOOM_OUT = 1
const followZoom = (speed: number, threeD: boolean) => johnFollowView(speed, threeD).zoom
/**
 * How many times life size to draw the car so it is always easy to see. Up close it is about 180 px long on
 * screen; as the camera rises it shrinks, but never below about 130 px, even with the whole country in view
 * (where it is drawn hundreds of kilometers long).
 */
const CAR_LENGTH_METERS = 5
const carScale = (mpp: number) => {
  const px = 130 + 70 * (mpp / 0.12) ** -0.25
  return Math.max(3, (px * mpp) / 0.4 / CAR_LENGTH_METERS)
}
/** The extra sharp detail is about 40 MB, so it is only fetched on a connection that looks fast and unmetered. */
function sharpDetailAllowed(): boolean {
  const connection = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string; type?: string}}).connection
  if (!connection) return true
  if (connection.saveData || connection.type === 'cellular') return false
  return !connection.effectiveType || connection.effectiveType === '4g'
}
const metersPerPixel = (zoom: number, lat: number) => (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
const EXAGGERATION = 1.3
const DEM = 'terrain-dem'
const ACCENT = '#ff5a1f'
/** The driven part of the route is sent to the map in blocks of this many vertices. */
const DONE_BLOCK = 60
const FINALE_CAMERA_MS = 3600
const FINALE_PIN_MS = 320

// Tiles come through the flyover's own tile store (see tile-store.ts), which keeps what it has fetched.
const IMAGERY_URL = IMAGERY_TEMPLATE
const DEM_URL = ELEVATION_TEMPLATE
/** Terrain is coarser than the picture: far fewer, bigger tiles, so it keeps up at speed (a road trip needs no more). */
const DEM_MAX_ZOOM = 11
const ESRI_ATTRIBUTION = 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'

// The same imagery three times over, at three levels of detail. The wide, blurry layers are always loaded under
// the sharp one, so a stretch the sharp tiles haven't reached yet shows blurry picture instead of black.
const STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'imagery-base': {type: 'raster', tiles: [IMAGERY_URL], tileSize: 256, maxzoom: 9, attribution: ESRI_ATTRIBUTION},
    'imagery-mid': {type: 'raster', tiles: [IMAGERY_URL], tileSize: 256, maxzoom: 13},
    imagery: {type: 'raster', tiles: [IMAGERY_URL], tileSize: 256, maxzoom: 19},
  },
  layers: [
    {id: 'imagery-base', type: 'raster', source: 'imagery-base'},
    {id: 'imagery-mid', type: 'raster', source: 'imagery-mid'},
    {id: 'imagery', type: 'raster', source: 'imagery'},
  ],
}

function buildTrack(coords: [number, number][]): ReplayTrack {
  const points: ReplayPoint[] = []
  let dist = 0
  for (const [lng, lat] of coords) {
    const prev = points[points.length - 1]
    if (prev) {
      const step = distanceMeters(prev.lng, prev.lat, lng, lat)
      if (step === 0) continue
      dist += step
    }
    points.push({t: 0, lng, lat, height: 0, dist})
  }
  // No timestamps in the GPX: drive at the trip's own average moving speed.
  for (const p of points) p.t = (p.dist / dist) * TRIP_MOVING_SECONDS
  return {
    kind: 'route',
    points,
    durationSeconds: TRIP_MOVING_SECONDS,
    lengthMeters: dist,
    start: {lng: points[0]!.lng, lat: points[0]!.lat},
    sourceT0: 0,
  }
}

const miles = (meters: number) => meters / 1609.344
const clock = (seconds: number) => `${Math.floor(seconds / 3600)}h ${String(Math.floor((seconds % 3600) / 60)).padStart(2, '0')}m`

export function JohnFlyover() {
  const nodeRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const trackRef = useRef<ReplayTrack | null>(null)
  const carRef = useRef<CarLayer | null>(null)
  const clockRef = useRef({t: 0, playing: false, speed: DEFAULT_SPEED as number, following: true, started: false})
  const followerRef = useRef(new CameraFollower())
  const stepRef = useRef<(now: number) => void>(() => {})
  const rafRef = useRef<number | null>(null)
  const lastTsRef = useRef(0)
  const doneBlockRef = useRef(-1)
  const zoomOffsetRef = useRef(0)
  const lastLatRef = useRef(40)
  const nudgeRef = useRef<(change: number) => void>(() => {})
  /** The tiles the camera is about to need (nearest first), and the rest of the trip, fetched in the background. */
  const aheadRef = useRef<Prefetcher | null>(null)
  const preloadRef = useRef<Prefetcher | null>(null)
  const aheadAtRef = useRef(0)
  const carPitchRef = useRef(0)
  const coordsRef = useRef<[number, number][] | null>(null)
  const stopsRef = useRef<JohnStop[]>([])
  const driveStopsKeyRef = useRef('')
  const finaleRef = useRef({active: false, revealStartedAt: 0})
  const finaleRafRef = useRef<number | null>(null)
  const tickFinaleRevealRef = useRef<() => void>(() => {})
  const finaleMarkersRef = useRef<{stop: JohnStop; marker: Marker; el: HTMLDivElement}[]>([])
  const carFinaleHiddenRef = useRef(false)
  const carFadeRafRef = useRef<number | null>(null)
  const finaleCameraSettledRef = useRef<(() => void) | null>(null)
  const [threeD, setThreeD] = useState(true)
  const threeDRef = useRef(threeD)
  useEffect(() => {
    threeDRef.current = threeD
  }, [threeD])

  const [ready, setReady] = useState(false)
  const [inFinale, setInFinale] = useState(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<number>(DEFAULT_SPEED)
  const [following, setFollowing] = useState(true)
  const [prep, setPrep] = useState({done: 0, total: 0})
  const [progress, setProgress] = useState({t: 0, fraction: 0, miles: 0})

  const prefetchAhead = useCallback(
    (t: number, speedNow: number) => {
      const track = trackRef.current
      if (!track) return
      const to = Math.min(track.durationSeconds, t + speedNow * AHEAD_SECONDS)
      const zoom = followZoom(speedNow, threeDRef.current)
      aheadRef.current?.enqueue(tileUrls(positionsAhead(track, t, to, Math.max(250, metersPerPixel(zoom, 38) * 180)), levelsForZoom(zoom, IMAGERY_URL, DEM_URL, DEM_MAX_ZOOM)))
    },
    [],
  )

  const cancelFinaleReveal = useCallback(() => {
    if (finaleRafRef.current !== null) {
      cancelAnimationFrame(finaleRafRef.current)
      finaleRafRef.current = null
    }
  }, [])

  const hideFinaleMarkers = useCallback(() => {
    for (const {el} of finaleMarkersRef.current) el.style.display = 'none'
  }, [])

  const restoreCarVisual = useCallback(() => {
    if (carFadeRafRef.current !== null) {
      cancelAnimationFrame(carFadeRafRef.current)
      carFadeRafRef.current = null
    }
    carFinaleHiddenRef.current = false
    carRef.current?.setOpacity(1)
  }, [])

  const fadeCarAfterFinaleCamera = useCallback(() => {
    const car = carRef.current
    if (!car || !finaleRef.current.active) return
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      carFinaleHiddenRef.current = true
      car.setOpacity(0)
      return
    }
    const began = performance.now()
    const step = (now: number) => {
      if (!finaleRef.current.active) {
        restoreCarVisual()
        return
      }
      const k = Math.min(1, (now - began) / CAR_FINALE_FADE_MS)
      car.setOpacity(1 - k)
      if (k < 1) carFadeRafRef.current = requestAnimationFrame(step)
      else {
        carFinaleHiddenRef.current = true
        car.setOpacity(0)
        carFadeRafRef.current = null
      }
    }
    carFadeRafRef.current = requestAnimationFrame(step)
  }, [restoreCarVisual])

  const exitFinale = useCallback(() => {
    const map = mapRef.current
    const wasFinale = finaleRef.current.active
    finaleRef.current.active = false
    setInFinale(false)
    cancelFinaleReveal()
    hideFinaleMarkers()
    restoreCarVisual()
    if (finaleCameraSettledRef.current && map) {
      map.off('moveend', finaleCameraSettledRef.current)
      finaleCameraSettledRef.current = null
    }
    if (!wasFinale) return
    if (map) {
      hideFinaleRouteLayers(map)
      setDriveProgressVisible(map, true)
      setImageryDimmed(map, false)
      if (map.getLayer('john-drive-stops')) map.setLayoutProperty('john-drive-stops', 'visibility', 'visible')
    }
  }, [cancelFinaleReveal, hideFinaleMarkers, restoreCarVisual])

  const syncFinaleMarkerVisibility = useCallback((revealed: number) => {
    finaleMarkersRef.current.forEach((entry, i) => {
      entry.el.style.display = i < revealed ? 'flex' : 'none'
    })
  }, [])

  const tickFinaleReveal = useCallback(() => {
    const stops = stopsRef.current
    if (!finaleRef.current.active || stops.length === 0) return
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const elapsed = performance.now() - finaleRef.current.revealStartedAt
    const revealed = reduced ? stops.length : finalePinsRevealed(stops.length, elapsed, FINALE_PIN_MS)
    syncFinaleMarkerVisibility(revealed)
    if (revealed < stops.length && !reduced) {
      finaleRafRef.current = requestAnimationFrame(() => tickFinaleRevealRef.current())
    } else {
      finaleRafRef.current = null
    }
  }, [syncFinaleMarkerVisibility])

  useEffect(() => {
    tickFinaleRevealRef.current = tickFinaleReveal
  })

  const enterFinale = useCallback(() => {
    const map = mapRef.current
    const coords = coordsRef.current
    if (!map || !coords || finaleRef.current.active) return
    finaleRef.current = {active: true, revealStartedAt: performance.now()}
    setInFinale(true)
    carFinaleHiddenRef.current = false
    carRef.current?.setOpacity(1)
    clockRef.current.following = false
    setFollowing(false)
    map.scrollZoom.enable()
    map.touchZoomRotate.enable()
    setDriveProgressVisible(map, false)
    ensureFinaleRouteLayers(map, coords)
    setImageryDimmed(map, true)
    if (map.getLayer('john-drive-stops')) map.setLayoutProperty('john-drive-stops', 'visibility', 'none')
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const bounds = coords.reduce((b, c) => b.extend(c), new LngLatBounds(coords[0], coords[0]))
    const onCameraSettled = () => {
      map.off('moveend', onCameraSettled)
      finaleCameraSettledRef.current = null
      if (finaleRef.current.active) fadeCarAfterFinaleCamera()
    }
    finaleCameraSettledRef.current = onCameraSettled
    map.on('moveend', onCameraSettled)
    map.fitBounds(bounds, {
      padding: JOHN_FIT_PADDING,
      bearing: 0,
      pitch: reduced || !threeDRef.current ? 0 : 4,
      duration: reduced ? 0 : FINALE_CAMERA_MS,
      essential: true,
    })
    cancelFinaleReveal()
    syncFinaleMarkerVisibility(reduced ? stopsRef.current.length : 0)
    if (!reduced) finaleRafRef.current = requestAnimationFrame(() => tickFinaleRevealRef.current())
  }, [cancelFinaleReveal, fadeCarAfterFinaleCamera, syncFinaleMarkerVisibility])

  const maybeEnterFinale = useCallback(
    (t: number) => {
      const track = trackRef.current
      if (!track) return
      if (shouldEnterFinale(t, track.durationSeconds, finaleRef.current.active)) enterFinale()
    },
    [enterFinale],
  )

  const place = useCallback((t: number, dt: number): boolean => {
    const map = mapRef.current
    const track = trackRef.current
    const car = carRef.current
    if (!map || !track || !car) return true
    const sample = sampleReplay(track, t)
    const mpp = metersPerPixel(map.getZoom(), sample.lat)
    const groundAt = (lng: number, lat: number) => map.queryTerrainElevation([lng, lat]) ?? 0
    const ground = groundAt(sample.lng, sample.lat)
    const distance = sample.distanceFraction * track.lengthMeters
    // The car follows the road closely; the camera takes the general heading over a stretch the size of the view, so
    // at speed it doesn't swing left and right with every bend.
    const carCourse = courseOver(track, distance, carCourseWindow(mpp)) ?? sample.course
    const cameraCourse = courseOver(track, distance, cameraCourseWindow(mpp)) ?? sample.course

    // Tip the nose with the road: ground a few meters ahead versus behind.
    const rad = (carCourse * Math.PI) / 180
    const lat0 = (sample.lat * Math.PI) / 180
    // The nose tilts with the road's slope over about 120 m. A short baseline reads the terrain's bumps as hills,
    // so the car rocked; the wanted angle is capped and then eased, so it only leans gently.
    const reach = 60
    const dLat = (Math.cos(rad) * reach) / 111_320
    const dLng = (Math.sin(rad) * reach) / (111_320 * Math.cos(lat0))
    const rise = groundAt(sample.lng + dLng, sample.lat + dLat) - groundAt(sample.lng - dLng, sample.lat - dLat)
    const wanted = threeDRef.current
      ? Math.min(10, Math.max(-10, (Math.atan2(rise, 2 * reach) * 180) / Math.PI))
      : 0
    carPitchRef.current = easeToward(carPitchRef.current, wanted, dt, 0.8)
    lastLatRef.current = sample.lat
    if (!carFinaleHiddenRef.current) {
      car.setScale(carScale(metersPerPixel(map.getZoom() + PRESET_ZOOM_OUT, sample.lat)))
      car.setState({
        lng: sample.lng,
        lat: sample.lat,
        altitude: ground,
        bearing: carCourse,
        pitch: carPitchRef.current,
        distance,
      })
    }

    const clockState = clockRef.current
    let settled = true
    if (!finaleRef.current.active && map.getSource('john-drive-stops')) {
      const visible = visibleStopsAtDistance(stopsRef.current, distance)
      const key = visible.map((s) => s.letter).join(',')
      if (key !== driveStopsKeyRef.current) {
        driveStopsKeyRef.current = key
        ;(map.getSource('john-drive-stops') as GeoJSONSource).setData({
          type: 'FeatureCollection',
          features: visible.map((s) => ({
            type: 'Feature',
            properties: {letter: s.letter},
            geometry: {type: 'Point', coordinates: [s.lng, s.lat]},
          })),
        })
      }
    }
    if (clockState.following && clockState.started && !finaleRef.current.active) {
      const view = johnFollowView(clockState.speed, threeDRef.current)
      const target = {
        lng: sample.lng,
        lat: sample.lat,
        elevation: ground,
        bearing: cameraCourse,
        pitch: view.pitch,
        zoom: view.zoom + zoomOffsetRef.current,
      }
      const pose = followerRef.current.step(dt, target)
      // Only the angle and height are smoothed. Gliding the position too would leave the car far ahead of the
      // camera at speed.
      pose.lng = target.lng
      pose.lat = target.lat
      followerRef.current.pose = pose
      settled = followerRef.current.isSettled(target)
      map.jumpTo({center: [pose.lng, pose.lat], bearing: pose.bearing, pitch: pose.pitch, zoom: pose.zoom})
    }
    // The part already driven is drawn bright: the long, finished stretch is only re-sent every so often,
    // the short stretch up to the car every frame (so it always reaches the car exactly).
    const dist = distance
    let lo = 0
    let hi = track.points.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (track.points[mid]!.dist <= dist) lo = mid
      else hi = mid - 1
    }
    const block = Math.floor(lo / DONE_BLOCK) * DONE_BLOCK
    const line = (coords: [number, number][]) => ({type: 'Feature' as const, properties: {}, geometry: {type: 'LineString' as const, coordinates: coords}})
    const oldSource = map.getSource('done-old') as GeoJSONSource | undefined
    const newSource = map.getSource('done-new') as GeoJSONSource | undefined
    if (oldSource && newSource) {
      if (block !== doneBlockRef.current) {
        doneBlockRef.current = block
        oldSource.setData(line(block >= 1 ? track.points.slice(0, block + 1).map((q) => [q.lng, q.lat]) : [[sample.lng, sample.lat], [sample.lng, sample.lat]]))
      }
      const recent: [number, number][] = track.points.slice(block, lo + 1).map((q) => [q.lng, q.lat])
      recent.push([sample.lng, sample.lat])
      newSource.setData(line(recent.length >= 2 ? recent : [[sample.lng, sample.lat], [sample.lng, sample.lat]]))
    }
    setProgress({t, fraction: sample.distanceFraction, miles: miles(distance)})
    return settled
  }, [])

  useEffect(() => {
    stepRef.current = (now: number) => {
      rafRef.current = null
      const state = clockRef.current
      const track = trackRef.current
      if (!track) return
      const dt = lastTsRef.current ? Math.min(0.25, (now - lastTsRef.current) / 1000) : 1 / 60
      lastTsRef.current = now
      if (state.playing) {
        state.t = Math.min(track.durationSeconds, state.t + dt * state.speed)
        if (now - aheadAtRef.current > 500) {
          aheadAtRef.current = now
          prefetchAhead(state.t, state.speed)
        }
        if (state.t >= track.durationSeconds) {
          state.playing = false
          setPlaying(false)
          maybeEnterFinale(state.t)
        }
      }
      const settled = place(state.t, dt)
      // Keep going while playing, and after a pause until the camera has glided to the car.
      if (state.playing || !settled) rafRef.current = requestAnimationFrame((ts) => stepRef.current(ts))
    }
  }, [place, prefetchAhead, maybeEnterFinale])

  const kick = useCallback(() => {
    if (rafRef.current === null) {
      lastTsRef.current = 0
      rafRef.current = requestAnimationFrame((ts) => stepRef.current(ts))
    }
  }, [])

  // Build the map, the route and the car.
  useEffect(() => {
    const node = nodeRef.current
    if (!node) return
    let cancelled = false
    addProtocol(TILE_PROTOCOL, async (params) => ({data: await loadTile(params.url)}))
    let map: MapLibreMap
    try {
      map = new MapLibreMap({container: node, style: STYLE, center: [-80, 36], zoom: 4, attributionControl: {compact: true}, maxPitch: 80})
    } catch {
      queueMicrotask(() => setFailed(true))
      return
    }
    mapRef.current = map
    map.addControl(new NavigationControl({showZoom: false, showCompass: true}), 'top-right')

    map.on('load', async () => {
      map.resize()
      // Start with the credits collapsed to a small (i) button; they still open on tap.
      const attrib = node.querySelector('.maplibregl-ctrl-attrib')
      attrib?.classList.remove('maplibregl-compact-show')
      attrib?.removeAttribute('open')
      try {
        const coords = (await (await fetch('/john/route.json')).json()) as [number, number][]
        if (cancelled) return
        coordsRef.current = coords
        stopsRef.current = buildJohnStops(coords)
        driveStopsKeyRef.current = ''
        trackRef.current = buildTrack(coords)
        aheadRef.current = new Prefetcher(4)
        // Get the map ready in the order it will be needed. First the essentials: the wide picture and terrain for the
        // whole route (so there is never a hole), then the middle detail along it, each from the start of the drive
        // onward. Once those are in, the sharper detail follows quietly (not on a slow or metered connection).
        const along = positionsAhead(trackRef.current, 0, trackRef.current.durationSeconds, 1500)
        const extra = new Prefetcher(3)
        let throttle = 0
        const essential: Prefetcher = new Prefetcher(4, (done, total) => {
          if (done === total || done - throttle >= 15) {
            throttle = done
            setPrep({done, total})
          }
          if (done === total && total > 0 && !cancelled && sharpDetailAllowed()) {
            extra.enqueue(tileUrls(along, [{template: IMAGERY_URL, z: 14, ring: 0}]))
          }
        })
        preloadRef.current = essential
        essential.enqueue(
          tileUrls(along, [
            ...[5, 6, 7, 8, 9].map((z) => ({template: IMAGERY_URL, z, ring: 1})),
            ...[5, 6, 7, 8, 9, DEM_MAX_ZOOM].map((z) => ({template: DEM_URL, z, ring: z === DEM_MAX_ZOOM ? 0 : 1})),
          ]),
        )
        essential.enqueue(tileUrls(along, [{template: IMAGERY_URL, z: 11, ring: 0}, {template: IMAGERY_URL, z: 12, ring: 0}, {template: IMAGERY_URL, z: 13, ring: 0}]))
        map.addSource(DEM, {
          type: 'raster-dem',
          tiles: [DEM_URL],
          encoding: 'terrarium',
          tileSize: 256,
          maxzoom: DEM_MAX_ZOOM,
          attribution: 'Terrain: Mapzen, Tilezen, USGS, NASA SRTM and others',
        })
        map.setTerrain({source: DEM, exaggeration: EXAGGERATION})
        map.setSky({
          'sky-color': '#8fb8e8',
          'horizon-color': '#dbe9f6',
          'fog-color': '#e8eef4',
          'sky-horizon-blend': 0.6,
          'horizon-fog-blend': 0.7,
          'fog-ground-blend': 0.2,
        })
        map.addSource('route', {type: 'geojson', data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: coords}}})
        map.addLayer({id: 'route-line', type: 'line', source: 'route', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#ffffff', 'line-opacity': 0.75, 'line-width': 3}})
        const empty = {type: 'Feature' as const, properties: {}, geometry: {type: 'LineString' as const, coordinates: [coords[0]!, coords[0]!]}}
        for (const id of ['done-old', 'done-new']) {
          map.addSource(id, {type: 'geojson', data: empty})
          map.addLayer({
            id,
            type: 'line',
            source: id,
            layout: {'line-cap': 'round', 'line-join': 'round'},
            paint: {'line-color': ACCENT, 'line-width': 5},
          })
        }
        map.addSource('john-drive-stops', {type: 'geojson', data: {type: 'FeatureCollection', features: []}})
        map.addLayer({
          id: 'john-drive-stops',
          type: 'circle',
          source: 'john-drive-stops',
          paint: {
            'circle-radius': 7,
            'circle-color': '#ffffff',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#dc2626',
          },
        })
        hideFinaleRouteLayers(map)
        finaleMarkersRef.current = stopsRef.current.map((stop) => {
          const el = document.createElement('div')
          el.className = 'john-finale-pin'
          el.innerHTML = `<span>${stop.letter}</span>`
          el.style.display = 'none'
          const marker = new Marker({element: el, anchor: 'center'})
          marker.setLngLat([stop.lng, stop.lat])
          marker.addTo(map)
          return {stop, marker, el}
        })
        const {CarLayer} = await import('./car-layer')
        if (cancelled) return
        const car = new CarLayer('/john/highlander.glb', 6)
        carRef.current = car
        map.addLayer(car)
        const bounds = coords.reduce((b, c) => b.extend(c), new LngLatBounds(coords[0], coords[0]))
        map.fitBounds(bounds, {padding: JOHN_FIT_PADDING, duration: 0})
        place(0, 1 / 60)
        setReady(true)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })

    // Dragging or tilting the map by hand hands the camera back. Zooming does not: while the camera follows the
    // car, the wheel and a pinch only move how far out it floats, so the car stays centered.
    const release = (event: {originalEvent?: unknown}) => {
      if (!event.originalEvent || !clockRef.current.started) return
      clockRef.current.following = false
      setFollowing(false)
      map.scrollZoom.enable()
      map.touchZoomRotate.enable()
    }
    const resizeCar = () => carRef.current?.setScale(carScale(metersPerPixel(map.getZoom() + PRESET_ZOOM_OUT, lastLatRef.current)))
    map.on('zoom', resizeCar)
    map.on('dragstart', release)
    map.on('rotatestart', release)
    map.on('pitchstart', release)

    const nudge = (change: number) => {
      zoomOffsetRef.current = Math.min(2, Math.max(-10, zoomOffsetRef.current + change))
    }
    const onWheel = (event: WheelEvent) => {
      if (!clockRef.current.following || !clockRef.current.started) return
      event.preventDefault()
      nudge(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0025))
      kick()
    }
    let pinch = 0
    const spread = (event: TouchEvent) => Math.hypot(event.touches[0]!.clientX - event.touches[1]!.clientX, event.touches[0]!.clientY - event.touches[1]!.clientY)
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !clockRef.current.following || !clockRef.current.started) {
        pinch = 0
        return
      }
      const now = spread(event)
      if (pinch > 0) nudge(Math.log2(now / pinch))
      pinch = now
      kick()
    }
    const onTouchEnd = () => {
      pinch = 0
    }
    node.addEventListener('wheel', onWheel, {passive: false})
    node.addEventListener('touchmove', onTouchMove, {passive: true})
    node.addEventListener('touchend', onTouchEnd)
    nudgeRef.current = nudge

    return () => {
      cancelled = true
      removeProtocol(TILE_PROTOCOL)
      node.removeEventListener('wheel', onWheel)
      node.removeEventListener('touchmove', onTouchMove)
      node.removeEventListener('touchend', onTouchEnd)
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
      if (finaleRafRef.current !== null) cancelAnimationFrame(finaleRafRef.current)
      finaleRafRef.current = null
      if (carFadeRafRef.current !== null) cancelAnimationFrame(carFadeRafRef.current)
      carFadeRafRef.current = null
      if (finaleCameraSettledRef.current) {
        map.off('moveend', finaleCameraSettledRef.current)
        finaleCameraSettledRef.current = null
      }
      for (const {marker} of finaleMarkersRef.current) marker.remove()
      finaleMarkersRef.current = []
      map.remove()
      mapRef.current = null
      carRef.current = null
    }
  }, [place, kick])

  const start = useCallback(() => {
    const map = mapRef.current
    const track = trackRef.current
    const state = clockRef.current
    if (!map || !track) return
    exitFinale()
    if (state.t >= track.durationSeconds) state.t = 0
    const begin = () => {
      state.started = true
      state.following = true
      setFollowing(true)
      map.scrollZoom.disable()
      map.touchZoomRotate.disable()
      const c = map.getCenter()
      followerRef.current.reset({lng: c.lng, lat: c.lat, elevation: 0, bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom()})
      state.playing = true
      setPlaying(true)
      kick()
    }
    if (state.started) {
      state.following = true
      setFollowing(true)
      map.scrollZoom.disable()
      map.touchZoomRotate.disable()
      const s = sampleReplay(track, state.t)
      followerRef.current.reset({
        lng: s.lng,
        lat: s.lat,
        elevation: 0,
        bearing: courseOver(track, s.distanceFraction * track.lengthMeters, cameraCourseWindow(metersPerPixel(followZoom(state.speed, threeDRef.current), s.lat))) ?? s.course,
        pitch: johnFollowView(state.speed, threeDRef.current).pitch,
        zoom: followZoom(state.speed, threeDRef.current) + zoomOffsetRef.current,
      })
      map.jumpTo({
        center: [s.lng, s.lat],
        bearing: courseOver(track, s.distanceFraction * track.lengthMeters, cameraCourseWindow(metersPerPixel(followZoom(state.speed, threeDRef.current), s.lat))) ?? s.course,
        pitch: johnFollowView(state.speed, threeDRef.current).pitch,
        zoom: followZoom(state.speed, threeDRef.current) + zoomOffsetRef.current,
      })
      state.playing = true
      setPlaying(true)
      kick()
      return
    }
    const s = sampleReplay(track, state.t)
    map.once('moveend', begin)
    const view = johnFollowView(state.speed, threeDRef.current)
    map.flyTo({
      center: [s.lng, s.lat],
      bearing:
        courseOver(track, s.distanceFraction * track.lengthMeters, cameraCourseWindow(metersPerPixel(followZoom(state.speed, threeDRef.current), s.lat))) ??
        s.course,
      pitch: view.pitch,
      zoom: view.zoom,
      duration: 3200,
      curve: 1.3,
      essential: true,
    })
  }, [exitFinale, kick])

  const pause = useCallback(() => {
    clockRef.current.playing = false
    setPlaying(false)
  }, [])

  const onScrub = useCallback(
    (value: number) => {
      const track = trackRef.current
      if (!track) return
      const t = value * track.durationSeconds
      if (t < track.durationSeconds - 0.5) exitFinale()
      else maybeEnterFinale(t)
      clockRef.current.t = t
      aheadRef.current?.dropQueued()
      clockRef.current.playing = false
      setPlaying(false)
      if (clockRef.current.started) {
        clockRef.current.following = true
        setFollowing(true)
        mapRef.current?.scrollZoom.disable()
        mapRef.current?.touchZoomRotate.disable()
      }
      kick()
    },
    [exitFinale, kick, maybeEnterFinale],
  )

  const changeThreeD = useCallback(
    (next: boolean) => {
      setThreeD(next)
      const map = mapRef.current
      if (!map) return
      const c = clockRef.current
      const inFlyover = c.started
      const followDrive = inFlyover && c.following && !finaleRef.current.active
      applyThreeD(map, next, {
        tilt: !inFlyover,
        preserveBearing: inFlyover && (c.following || finaleRef.current.active),
        animatePitch: !followDrive,
        demTiles: DEM_URL,
        demMaxZoom: DEM_MAX_ZOOM,
        exaggeration: EXAGGERATION,
      })
      if (followDrive) {
        const center = map.getCenter()
        followerRef.current.reset({
          lng: center.lng,
          lat: center.lat,
          elevation: 0,
          bearing: map.getBearing(),
          pitch: map.getPitch(),
          zoom: map.getZoom(),
        })
      }
      kick()
    },
    [kick],
  )

  const recenter = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    exitFinale()
    const c = map.getCenter()
    followerRef.current.reset({lng: c.lng, lat: c.lat, elevation: 0, bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom()})
    clockRef.current.following = true
    setFollowing(true)
    map.scrollZoom.disable()
    map.touchZoomRotate.disable()
    kick()
  }, [exitFinale, kick])

  const changeSpeed = (next: number) => {
    exitFinale()
    clockRef.current.speed = next
    setSpeed(next)
    kick()
  }

  return (
    <main className="john-flyover fixed inset-0 bg-black text-white">
      <div ref={nodeRef} style={{position: 'absolute', inset: 0}} />
      <ThreeDButton threeD={threeD} onChange={changeThreeD} />
      <header className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-3 md:left-4 md:top-4">
        <a href="/john" className="pointer-events-auto rounded-full bg-black/55 px-3.5 py-2 text-[13px] font-semibold backdrop-blur-md">
          ← Trip
        </a>
        <p className="rounded-full bg-black/55 px-3.5 py-2 text-[13px] font-semibold backdrop-blur-md">Lil Road Trip</p>
      </header>
      {failed ? (
        <p role="status" className="absolute inset-x-4 top-1/2 z-10 -translate-y-1/2 rounded-2xl bg-black/70 p-4 text-center text-sm">
          The flyover needs WebGL and couldn’t start in this browser.
        </p>
      ) : null}
      <div className="absolute right-[12px] top-[115px] md:right-4 md:top-[119px] z-10 flex flex-col overflow-hidden rounded-md bg-white shadow ring-1 ring-black/10">
        {(['+', '−'] as const).map((sign) => (
          <button
            key={sign}
            type="button"
            aria-label={sign === '+' ? 'Zoom in' : 'Zoom out'}
            onClick={() => {
              const map = mapRef.current
              if (!map) return
              if (clockRef.current.following && clockRef.current.started) {
                nudgeRef.current(sign === '+' ? 0.7 : -0.7)
                kick()
              } else if (sign === '+') map.zoomIn()
              else map.zoomOut()
            }}
            className="flex h-[29px] w-[29px] items-center justify-center text-[18px] font-bold leading-none text-black first:border-b first:border-black/10"
          >
            {sign}
          </button>
        ))}
      </div>
      {ready && shouldShowRecenterButton({following, inFinale, playing}) ? (
        <button
          type="button"
          onClick={recenter}
          className="absolute left-1/2 top-16 z-10 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-black shadow-lg"
        >
          Re-center
        </button>
      ) : null}
      <section
        aria-label="Flyover controls"
        className="absolute inset-x-3 bottom-3 z-10 mx-auto max-w-[640px] rounded-2xl bg-black/65 p-3 backdrop-blur-md md:bottom-5"
      >
        {ready && prep.total > 0 && prep.done < prep.total ? (
          <div className="mb-2.5" role="status">
            <p className="flex justify-between text-[12px] tabular-nums text-white/75">
              <span>Getting the map ready along the route…</span>
              <span>{Math.floor((prep.done / prep.total) * 100)}%</span>
            </p>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-[#ff5a1f] transition-[width]" style={{width: `${(prep.done / prep.total) * 100}%`}} />
            </div>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            type="button"
            disabled={!ready}
            onClick={playing ? pause : start}
            className="flex h-11 min-w-[104px] items-center justify-center gap-2 rounded-full bg-white px-5 text-[14px] font-bold text-black disabled:opacity-40"
          >
            {playing ? 'Pause' : progress.fraction >= 0.999 ? 'Replay' : 'Play'}
          </button>
          <div className="flex min-w-[260px] flex-1 rounded-full bg-white/15 p-1" role="group" aria-label="Speed">
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={speed === value}
                onClick={() => changeSpeed(value)}
                className={`h-9 flex-1 rounded-full px-1.5 text-[12px] font-bold ${speed === value ? 'bg-white text-black' : 'text-white/75'}`}
              >
                {value}×
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(progress.fraction * 1000)}
          disabled={!ready}
          onChange={(event) => onScrub(Number(event.target.value) / 1000)}
          aria-label="Trip progress"
          className="mt-3 w-full accent-[#ff5a1f]"
        />
        <p className="mt-1 flex justify-between text-[12px] tabular-nums text-white/75">
          <span>
            Mile {Math.round(progress.miles).toLocaleString('en-US')} of 1,210
          </span>
          <span>{clock(progress.t)} driving</span>
        </p>
      </section>
    </main>
  )
}
