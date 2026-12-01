'use client'

import {useCallback, useEffect, useRef, useState} from 'react'
import {LngLatBounds, Map as MapLibreMap, NavigationControl} from 'maplibre-gl'
import type {GeoJSONSource, StyleSpecification} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/lib/maplibre-worker'
import {CameraFollower} from '@/lib/flyover/camera-follow'
import {sampleReplay, type ReplayPoint, type ReplayTrack} from '@/lib/flyover/replay-track'
import {distanceMeters} from '@/lib/flyover/replay-track'
import type {CarLayer} from './car-layer'

const TRIP_MOVING_SECONDS = 17 * 3600 + 56 * 60
/** Replay speed (x real time) and how high the camera floats at it: the faster it goes, the higher and wider. */
const SPEEDS = [60, 150, 300, 600] as const
const DEFAULT_SPEED = 150
const FOLLOW_PITCH = 66
const followZoom = (speed: number) => (speed <= 60 ? 17.2 : speed <= 150 ? 16.3 : speed <= 300 ? 15.5 : 14.8)
const metersPerPixel = (zoom: number, lat: number) => (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
const EXAGGERATION = 1.3
const DEM = 'terrain-dem'
const ACCENT = '#ff5a1f'
/** The driven part of the route is sent to the map in blocks of this many vertices. */
const DONE_BLOCK = 60

const IMAGERY_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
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

const tileOf = (lng: number, lat: number, z: number) => {
  const n = 2 ** z
  const x = Math.floor(((lng + 180) / 360) * n)
  const rad = (lat * Math.PI) / 180
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)
  return {x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y))}
}

/** Warms the browser's cache with the coarse tiles along the route, a few at a time and out of the way. */
function warmTiles(coords: [number, number][], isCancelled: () => boolean) {
  const urls = new Set<string>()
  const add = (template: string, z: number, ring: number) => {
    for (const [lng, lat] of coords) {
      const {x, y} = tileOf(lng, lat, z)
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          urls.add(template.replace('{z}', String(z)).replace('{x}', String(x + dx)).replace('{y}', String(y + dy)))
        }
      }
    }
  }
  add(IMAGERY_URL, 9, 1)
  add(DEM_URL, DEM_MAX_ZOOM, 0)
  const queue = [...urls]
  const worker = async () => {
    while (queue.length && !isCancelled()) {
      const url = queue.shift()!
      try {
        await fetch(url, {mode: 'no-cors', priority: 'low'} as RequestInit)
      } catch {
        /* a tile that doesn't come now is just fetched when needed */
      }
    }
  }
  for (let i = 0; i < 4; i++) void worker()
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

  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<number>(DEFAULT_SPEED)
  const [following, setFollowing] = useState(true)
  const [progress, setProgress] = useState({t: 0, fraction: 0, miles: 0})

  const place = useCallback((t: number, dt: number): boolean => {
    const map = mapRef.current
    const track = trackRef.current
    const car = carRef.current
    if (!map || !track || !car) return true
    const sample = sampleReplay(track, t)
    const groundAt = (lng: number, lat: number) => map.queryTerrainElevation([lng, lat]) ?? 0
    const ground = groundAt(sample.lng, sample.lat)
    const distance = sample.distanceFraction * track.lengthMeters

    // Tip the nose with the road: ground a few meters ahead versus behind.
    const rad = (sample.course * Math.PI) / 180
    const lat0 = (sample.lat * Math.PI) / 180
    const dLat = (Math.cos(rad) * 8) / 111_320
    const dLng = (Math.sin(rad) * 8) / (111_320 * Math.cos(lat0))
    const slope = Math.atan2(groundAt(sample.lng + dLng, sample.lat + dLat) - groundAt(sample.lng - dLng, sample.lat - dLat), 16)
    car.setScale(Math.min(150, Math.max(3, 45 * metersPerPixel(map.getZoom(), sample.lat))))
    car.setState({
      lng: sample.lng,
      lat: sample.lat,
      altitude: ground,
      bearing: sample.course,
      pitch: (slope * 180) / Math.PI,
      distance,
    })

    const clockState = clockRef.current
    let settled = true
    if (clockState.following && clockState.started) {
      const target = {
        lng: sample.lng,
        lat: sample.lat,
        elevation: ground,
        bearing: sample.course,
        pitch: FOLLOW_PITCH,
        zoom: followZoom(clockState.speed),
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
        if (state.t >= track.durationSeconds) {
          state.playing = false
          setPlaying(false)
        }
      }
      const settled = place(state.t, dt)
      // Keep going while playing, and after a pause until the camera has glided to the car.
      if (state.playing || !settled) rafRef.current = requestAnimationFrame((ts) => stepRef.current(ts))
    }
  }, [place])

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
    let map: MapLibreMap
    try {
      map = new MapLibreMap({container: node, style: STYLE, center: [-80, 36], zoom: 4, attributionControl: {compact: true}, maxPitch: 80})
    } catch {
      queueMicrotask(() => setFailed(true))
      return
    }
    mapRef.current = map
    map.addControl(new NavigationControl({showCompass: true}), 'top-right')

    map.on('load', async () => {
      map.resize()
      // Start with the credits collapsed to a small (i) button; they still open on tap.
      const attrib = node.querySelector('.maplibregl-ctrl-attrib')
      attrib?.classList.remove('maplibregl-compact-show')
      attrib?.removeAttribute('open')
      try {
        const coords = (await (await fetch('/john/route.json')).json()) as [number, number][]
        if (cancelled) return
        trackRef.current = buildTrack(coords)
        warmTiles(coords, () => cancelled)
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
        const {CarLayer} = await import('./car-layer')
        if (cancelled) return
        const car = new CarLayer('/john/highlander.glb', 6)
        carRef.current = car
        map.addLayer(car)
        const bounds = coords.reduce((b, c) => b.extend(c), new LngLatBounds(coords[0], coords[0]))
        map.fitBounds(bounds, {padding: {top: 70, left: 50, right: 50, bottom: 210}, duration: 0})
        place(0, 1 / 60)
        setReady(true)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })

    // Dragging or tilting the map by hand hands the camera back.
    const release = (event: {originalEvent?: unknown}) => {
      if (!event.originalEvent || !clockRef.current.started) return
      clockRef.current.following = false
      setFollowing(false)
    }
    map.on('dragstart', release)
    map.on('rotatestart', release)
    map.on('pitchstart', release)
    map.on('zoomstart', release)

    return () => {
      cancelled = true
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      rafRef.current = null
      map.remove()
      mapRef.current = null
      carRef.current = null
    }
  }, [place])

  const start = useCallback(() => {
    const map = mapRef.current
    const track = trackRef.current
    const state = clockRef.current
    if (!map || !track) return
    if (state.t >= track.durationSeconds) state.t = 0
    const begin = () => {
      state.started = true
      state.following = true
      setFollowing(true)
      const c = map.getCenter()
      followerRef.current.reset({lng: c.lng, lat: c.lat, elevation: 0, bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom()})
      state.playing = true
      setPlaying(true)
      kick()
    }
    if (state.started) {
      state.playing = true
      setPlaying(true)
      kick()
      return
    }
    const s = sampleReplay(track, state.t)
    map.once('moveend', begin)
    map.flyTo({center: [s.lng, s.lat], bearing: s.course, pitch: FOLLOW_PITCH, zoom: followZoom(state.speed), duration: 3200, curve: 1.3, essential: true})
  }, [kick])

  const pause = useCallback(() => {
    clockRef.current.playing = false
    setPlaying(false)
  }, [])

  const onScrub = useCallback(
    (value: number) => {
      const track = trackRef.current
      if (!track) return
      clockRef.current.t = value * track.durationSeconds
      clockRef.current.playing = false
      setPlaying(false)
      if (clockRef.current.started) {
        clockRef.current.following = true
        setFollowing(true)
      }
      kick()
    },
    [kick],
  )

  const recenter = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const c = map.getCenter()
    followerRef.current.reset({lng: c.lng, lat: c.lat, elevation: 0, bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom()})
    clockRef.current.following = true
    setFollowing(true)
    kick()
  }, [kick])

  const changeSpeed = (next: number) => {
    clockRef.current.speed = next
    setSpeed(next)
  }

  return (
    <main className="fixed inset-0 bg-black text-white">
      <div ref={nodeRef} style={{position: 'absolute', inset: 0}} />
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
      {ready && !following ? (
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
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!ready}
            onClick={playing ? pause : start}
            className="flex h-11 min-w-[104px] items-center justify-center gap-2 rounded-full bg-white px-5 text-[14px] font-bold text-black disabled:opacity-40"
          >
            {playing ? 'Pause' : progress.fraction >= 0.999 ? 'Replay' : 'Play'}
          </button>
          <div className="flex rounded-full bg-white/15 p-1" role="group" aria-label="Speed">
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={speed === value}
                onClick={() => changeSpeed(value)}
                className={`h-9 rounded-full px-3 text-[12px] font-bold ${speed === value ? 'bg-white text-black' : 'text-white/75'}`}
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
