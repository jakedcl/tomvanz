import type {Map as MapLibreMap} from 'maplibre-gl'
import {FLIGHT_PATH_COLOR} from '@/lib/flight-color'
import {droneRegistry, flightDroneColor} from '@/lib/pilot'
import {neonTrailColor, trackColor} from '@/lib/track-color'
import {lineCoordinates, type FlightDoc, type MapData, type SelectedItem} from '@/lib/sanity/types'
import {GROUND_CLEARANCE_METERS} from '@/lib/flyover/altitude'
import {CameraFollower, easeToward, type CameraPose} from '@/lib/flyover/camera-follow'
import {craftVisualForRouteActivity} from '@/lib/flyover/craft-models'
import {courseOver, craftCourseWindow} from '@/lib/flyover/course-windows'
import {
  flightChaseLookAheadMeters,
  followDeadzoneMeters,
  initialFollowBearing,
  nudgeFramedCenter,
  offsetLngLatMeters,
  replayFocusFraction,
  replayFollowPadding,
} from '@/lib/flyover/framed-follow'
import {browsePoseAfterExit} from '@/lib/flyover/exit-browse'
import {followView} from '@/lib/flyover/follow-view'
import {loadFlightTracks} from '@/lib/flyover/flight-tracks-client'
import type {ReplayController, ReplayFrame} from '@/lib/flyover/replay-controller'
import {distanceMeters, type ReplayTrack} from '@/lib/flyover/replay-track'
import {waitForMapReplayReady} from '@/lib/flyover/replay-map-ready'
import {LowPass} from '@/lib/flyover/smooth'
import {
  displayFlightPoints,
  flightPathAltitudes,
  sampleFlightPath3D,
} from '@/lib/flyover/flight-path-display'
import {fallbackHeight, type Point3} from '@/lib/flyover/track3d'
import type {FlyoverLayer, MarkerState, TubeFlight} from './flyover-layer'

/** Flights only become tubes once the map is tilted past this many degrees. */
export const TUBE_MIN_PITCH = 20
/** Most tubes built at once; the nearest to the middle of the view win. */
const MAX_TUBES = 60
/** How far past the edge of the screen (as a share of its size) flights still get tubes, so panning feels solid. */
const VIEW_PADDING = 0.25
/** While the map keeps moving (the follow camera never stops), the tubes are still brought up to date this often. */
const MAX_SYNC_WAIT_MS = 500
/** How long the camera takes to glide back to where it was when a replay ends. */
const RETURN_DURATION_MS = 2400
/** The trail's name on the map (routes; a flight's trail is drawn on its tube instead). */
const TRAIL_SOURCE = 'replay-trail-src'
const TRAIL_LAYER = 'replay-trail'
/** After a replay ends: how long the neon takes to fade back, and how long the marker takes to fade away. */
const NEON_FADE_SECONDS = 1.8
const MARKER_FADE_DELAY_SECONDS = 0.5
const MARKER_FADE_SECONDS = 1.2
/** The camera stays at least this far above the ground behind the marker (meters, as drawn). */
const CAMERA_CLEARANCE_METERS = 30
/** The clock waits this long at the start for the camera to fly in (a safety: it's shortened once the fly-in starts). */
const INTRO_WAIT_MS = 4000

export type FlyoverDeps = {
  getData: () => MapData
  getSelected: () => SelectedItem | null
  isThreeD: () => boolean
  replay: ReplayController
  /** Turns 3D mode off or on (used to put the map back how it was when a replay ends). */
  requestThreeD: (on: boolean) => void
  /** After exit, align terrain and pitch with the 3D toggle (toggle state may have changed during replay). */
  syncBrowseMode: () => void
  /** Pixels at the bottom of the map that something (the phone sheet) covers, so the marker is kept above it. */
  getBottomInset?: () => number
  /** Pixels from the container top to the bottom of the floating search / map chrome. */
  getTopChromeInset?: () => number
  /** Desktop sidebar width when the detail panel is open (shifts padding left). */
  getDesktopInsetLeft?: () => number
  /** Draws the replay marker with plain DOM, if the 3D layer can't be used (no WebGL2, failed to load). */
  fallbackMarker: {show: (frame: ReplayFrame) => void; hide: () => void}
}

export type FlyoverHandle = {
  /** Call when the flights shown, the selection, or 3D mode changed. */
  sync: () => void
  /** The flight whose floating tube is nearest a screen point (within `maxPx`), if tubes are showing. */
  pickFlight: (x: number, y: number, maxPx?: number) => {id: string; distance: number} | null
  /**
   * Ease to the chase view at the path start and wait for tiles/terrain to settle. Call before `replay.play()`
   * so replay opens with one smooth move, not a later intro fighting other camera calls.
   */
  prepareReplay: (options?: {instant?: boolean}) => Promise<void>
  dispose: () => void
}

type Bounds = {west: number; south: number; east: number; north: number}

function flightBounds(flight: FlightDoc): Bounds | null {
  const coords = lineCoordinates(flight.path)
  if (coords.length < 2) return null
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity
  for (const [lng, lat] of coords) {
    west = Math.min(west, lng)
    east = Math.max(east, lng)
    south = Math.min(south, lat)
    north = Math.max(north, lat)
  }
  return {west, south, east, north}
}

/**
 * Everything the map does for the 3D flyover, in one place: floating flight tubes (only built when the map is
 * tilted, only for flights near the screen, only for the ones the filters leave), the replay marker, and the
 * camera that follows it. three.js is loaded the first time any of it is needed.
 */
export function createFlyover(map: MapLibreMap, deps: FlyoverDeps): FlyoverHandle {
  const {replay} = deps
  let layer: FlyoverLayer | null = null
  let layerPromise: Promise<FlyoverLayer | null> | null = null
  let layerFailed = false
  let disposed = false
  let syncTimer: ReturnType<typeof setTimeout> | null = null
  let syncToken = 0
  const boundsCache = new Map<string, Bounds | null>()

  const ensureLayer = (): Promise<FlyoverLayer | null> => {
    if (layer) return Promise.resolve(layer)
    if (layerFailed || disposed) return Promise.resolve(null)
    layerPromise ??= import('./flyover-layer')
      .then(({FlyoverLayer}) => {
        if (disposed) return null
        const created = new FlyoverLayer({tubeColor: FLIGHT_PATH_COLOR})
        map.addLayer(created)
        layer = created
        return created
      })
      .catch(() => {
        layerFailed = true
        return null
      })
    return layerPromise
  }

  // ---- Tubes ----

  const tubesWanted = () => deps.isThreeD() && map.getPitch() > TUBE_MIN_PITCH && Boolean(map.getTerrain())

  const selectedFlightId = () => {
    const selected = deps.getSelected()
    return selected?.kind === 'flight' ? selected.id : null
  }

  const selectedFlightColor = () => {
    const id = selectedFlightId()
    if (!id) return FLIGHT_PATH_COLOR
    const flight = deps.getData().flights.find((item) => item._id === id)
    if (!flight) return FLIGHT_PATH_COLOR
    return flightDroneColor(flight, droneRegistry(deps.getData().drones))
  }

  function flightsInView(): FlightDoc[] {
    const view = map.getBounds()
    const padLng = (view.getEast() - view.getWest()) * VIEW_PADDING
    const padLat = (view.getNorth() - view.getSouth()) * VIEW_PADDING
    const west = view.getWest() - padLng
    const east = view.getEast() + padLng
    const south = view.getSouth() - padLat
    const north = view.getNorth() + padLat
    const center = map.getCenter()
    const selectedId = selectedFlightId()
    const inView: {flight: FlightDoc; distance: number}[] = []
    for (const flight of deps.getData().flights) {
      let bounds = boundsCache.get(flight._id)
      if (bounds === undefined) {
        bounds = flightBounds(flight)
        boundsCache.set(flight._id, bounds)
      }
      if (!bounds) continue
      const visible = bounds.east >= west && bounds.west <= east && bounds.north >= south && bounds.south <= north
      if (!visible && flight._id !== selectedId) continue
      const distance = Math.hypot((bounds.west + bounds.east) / 2 - center.lng, (bounds.south + bounds.north) / 2 - center.lat)
      inView.push({flight, distance: flight._id === selectedId ? -1 : distance})
    }
    return inView.sort((a, b) => a.distance - b.distance).slice(0, MAX_TUBES).map((item) => item.flight)
  }

  // Kept by flight so the same array comes back each time (the layer skips rebuilding what hasn't changed).
  const fallbackTracks = new Map<string, Point3[]>()
  /** Tube points for the open flight — drone snaps to this path in 3D replay. */
  let selectedTubePoints: Point3[] | null = null
  const fallbackTrack = (flight: FlightDoc): Point3[] => {
    let track = fallbackTracks.get(flight._id)
    if (!track) {
      const height = fallbackHeight(flight.maxHeightMeters)
      track = lineCoordinates(flight.path).map(([lng, lat]): Point3 => [lng, lat, height])
      fallbackTracks.set(flight._id, track)
    }
    return track
  }

  async function syncTubesNow() {
    const token = ++syncToken
    if (disposed) return
    if (!tubesWanted()) {
      layer?.setFlights([])
      selectedTubePoints = null
      applyLineVisibility()
      return
    }
    const active = await ensureLayer()
    if (!active || token !== syncToken || disposed) return
    active.setSelected(selectedFlightId())
    const flights = flightsInView()
    const tracks = await loadFlightTracks(flights.map((flight) => flight._id))
    if (token !== syncToken || disposed || !tubesWanted()) return
    const items: TubeFlight[] = []
    for (const flight of flights) {
      const track = tracks.get(flight._id)
      if (track === undefined) continue // the download failed: leave it out rather than guess
      items.push({id: flight._id, points: track ?? fallbackTrack(flight)})
    }
    active.setFlights(items)
    const sid = selectedFlightId()
    if (sid) {
      const flight = flights.find((f) => f._id === sid)
      const track = tracks.get(sid)
      selectedTubePoints = track ?? (flight ? fallbackTrack(flight) : null)
    } else {
      selectedTubePoints = null
    }
    applyLineVisibility()
  }

  let syncDueSince = 0
  const scheduleSync = (delay = 120) => {
    const now = performance.now()
    if (syncTimer) clearTimeout(syncTimer)
    else syncDueSince = now
    // Keep postponing while the map moves, but never longer than MAX_SYNC_WAIT_MS in all.
    const wait = Math.max(0, Math.min(delay, syncDueSince + MAX_SYNC_WAIT_MS - now))
    syncTimer = setTimeout(() => {
      syncTimer = null
      void syncTubesNow()
    }, wait)
  }

  // ---- The flat lines ----

  /**
   * A flight that has a floating tube doesn't also keep its flat line (and click target) on the ground under
   * it. Flights without a tube (not built yet, or flat 2D) keep theirs, and they all come back with 2D.
   */
  function applyLineVisibility() {
    const withTube = tubesWanted() && layer ? new Set(layer.tubeIds()) : new Set<string>()
    for (const flight of deps.getData().flights) {
      const visibility = withTube.has(flight._id) ? 'none' : 'visible'
      for (const prefix of ['flight-line-', 'flight-casing-', 'flight-hit-']) {
        const id = `${prefix}${flight._id}`
        if (!map.getLayer(id)) continue
        if ((map.getLayoutProperty(id, 'visibility') ?? 'visible') !== visibility) {
          map.setLayoutProperty(id, 'visibility', visibility)
        }
      }
    }
  }

  // ---- Replay marker, trail and fades ----

  // Terrain readings jump when tiles load, so the ground glides; the marker's own height is already smooth.
  const groundSmooth = new LowPass(0.55)
  const altitudeSmooth = new LowPass(0.28)
  const liftSmooth = new LowPass(0.65)
  let lastReplayT = -1
  let visualTs = 0
  /** The marker for the latest frame (the camera and the layer share it, so they never disagree by a frame). */
  let lastMarker: MarkerState | null = null
  /** 0 to 1: how neon the flown part of the path is. */
  let neon = 0
  /** 0 to 1: how visible the marker is. */
  let markerOpacity = 0
  let endFade: {startedAt: number} | null = null
  let fadeRaf: number | null = null

  const groundAt = (lng: number, lat: number) => map.queryTerrainElevation([lng, lat]) ?? 0

  let craftBearing = 0
  let lockedFollowBearing: number | null = null
  let framedCenter: {lng: number; lat: number} | null = null
  let pathPitch = 0
  let pathDistance = 0

  function resetFramedFollow() {
    lockedFollowBearing = null
    framedCenter = null
  }

  function syncFramedFollow(frame: ReplayFrame, track: ReplayTrack | null, zoom: number) {
    if (!track || !deps.isThreeD() || flatFlyover()) return
    const width = map.getContainer().clientWidth
    if (lockedFollowBearing === null) {
      lockedFollowBearing = initialFollowBearing(track, zoom, frame.lat)
      framedCenter = {lng: frame.lng, lat: frame.lat}
    }
    if (!framedCenter) framedCenter = {lng: frame.lng, lat: frame.lat}
    const deadzone = followDeadzoneMeters(frame.lat, zoom, width)
    framedCenter = nudgeFramedCenter(framedCenter, {lng: frame.lng, lat: frame.lat}, deadzone)
  }

  function metersPerPixelAt(lat: number, zoom: number) {
    return (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
  }

  function refreshCourses(frame: ReplayFrame, track: ReplayTrack | null, followZoom: number) {
    if (!track) {
      craftBearing = frame.course
      pathDistance = frame.distanceFraction * 0
      return
    }
    pathDistance = frame.distanceFraction * track.lengthMeters
    const mpp = metersPerPixelAt(frame.lat, followZoom)
    craftBearing = courseOver(track, pathDistance, craftCourseWindow(mpp)) ?? frame.course
    const rad = (craftBearing * Math.PI) / 180
    const lat0 = (frame.lat * Math.PI) / 180
    const dLat = (Math.cos(rad) * 8) / 111_320
    const dLng = (Math.sin(rad) * 8) / (111_320 * Math.cos(lat0))
    const slope = Math.atan2(
      groundAt(frame.lng + dLng, frame.lat + dLat) - groundAt(frame.lng - dLng, frame.lat - dLat),
      16,
    )
    pathPitch = (slope * 180) / Math.PI
  }

  const flatFlyover = () => !deps.isThreeD()

  function computeMarker(frame: ReplayFrame, dtSeconds: number): MarkerState {
    const ground = groundSmooth.next(groundAt(frame.lng, frame.lat), dtSeconds)
    const topDown = flatFlyover()
    if (frame.kind === 'route') {
      const selected = deps.getSelected()
      const activity = selected?.kind === 'track' ? deps.getData().tracks.find((t) => t._id === selected.id)?.activity : undefined
      const visual = craftVisualForRouteActivity(activity)
      return {
        lng: frame.lng,
        lat: frame.lat,
        altitude: ground,
        ground,
        onGround: true,
        color: trackColor(activity ?? 'other'),
        opacity: 1,
        bearing: craftBearing,
        pitch: topDown ? 0 : pathPitch,
        topDown,
        visual,
        distance: pathDistance,
      }
    }
    if (topDown) {
      return {
        lng: frame.lng,
        lat: frame.lat,
        altitude: ground,
        ground,
        onGround: true,
        color: selectedFlightColor(),
        opacity: 1,
        bearing: craftBearing,
        pitch: 0,
        topDown: true,
        visual: 'flight',
        distance: pathDistance,
      }
    }
    const exaggeration = map.getTerrain()?.exaggeration ?? 1
    const takeoff = groundAt(frame.start.lng, frame.start.lat)
    const tubePts = selectedTubePoints
    if (tubePts && tubePts.length >= 2) {
      const smoothed = displayFlightPoints(tubePts)
      const altitudes = flightPathAltitudes(smoothed, takeoff, exaggeration)
      const onPath = sampleFlightPath3D(smoothed, altitudes, frame.distanceFraction)
      if (onPath) {
        const pathGround = groundSmooth.next(groundAt(onPath.lng, onPath.lat), dtSeconds)
        const altitude = altitudeSmooth.next(onPath.altitude, dtSeconds)
        return {
          lng: onPath.lng,
          lat: onPath.lat,
          altitude,
          ground: pathGround,
          onGround: false,
          color: selectedFlightColor(),
          opacity: 1,
          bearing: craftBearing,
          pitch: 0,
          visual: 'flight',
          distance: pathDistance,
        }
      }
    }
    const raw = takeoff + exaggeration * frame.height
    const altitude = altitudeSmooth.next(raw, dtSeconds)
    return {
      lng: frame.lng,
      lat: frame.lat,
      altitude,
      ground,
      onGround: false,
      color: selectedFlightColor(),
      opacity: 1,
      bearing: craftBearing,
      pitch: 0,
      visual: 'flight',
      distance: pathDistance,
    }
  }

  // The part of a route already covered, drawn as a bright line over it (a flight does this on its tube instead).
  let trailTrack: ReturnType<ReplayController['getTrack']> = null
  let lastTrail = {progress: -1, neon: -1}

  function removeRouteTrail() {
    if (map.getLayer(TRAIL_LAYER)) map.removeLayer(TRAIL_LAYER)
    if (map.getSource(TRAIL_SOURCE)) map.removeSource(TRAIL_SOURCE)
    trailTrack = null
    lastTrail = {progress: -1, neon: -1}
  }

  /** The route's bright trail colour: neon green for a hike, neon blue for a bike ride. */
  const trailRgb = (): [number, number, number] => {
    const selected = deps.getSelected()
    const activity = selected?.kind === 'track' ? deps.getData().tracks.find((t) => t._id === selected.id)?.activity : undefined
    const value = Number.parseInt(neonTrailColor(activity ?? 'other').slice(1), 16)
    return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  }
  let trailRgbNow: [number, number, number] = [255, 176, 46]
  const trailColor = (alpha: number) => `rgba(${trailRgbNow[0]},${trailRgbNow[1]},${trailRgbNow[2]},${alpha.toFixed(3)})`

  function updateRouteTrail(frame: ReplayFrame, progress: number, glow: number) {
    const track = replay.getTrack()
    if (frame.kind !== 'route' || !track || glow < 0.01 || progress < 0.0005) {
      if (map.getLayer(TRAIL_LAYER) && map.getLayoutProperty(TRAIL_LAYER, 'visibility') !== 'none') {
        map.setLayoutProperty(TRAIL_LAYER, 'visibility', 'none')
      }
      return
    }
    if (trailTrack !== track) {
      removeRouteTrail()
      trailRgbNow = trailRgb()
      map.addSource(TRAIL_SOURCE, {
        type: 'geojson',
        lineMetrics: true,
        data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: track.points.map((p) => [p.lng, p.lat])}},
      })
      map.addLayer({
        id: TRAIL_LAYER,
        type: 'line',
        source: TRAIL_SOURCE,
        layout: {'line-join': 'round', 'line-cap': 'round'},
        paint: {'line-width': 5, 'line-gradient': ['interpolate', ['linear'], ['line-progress'], 0, trailColor(0), 1, trailColor(0)]},
      })
      trailTrack = track
    }
    if (map.getLayoutProperty(TRAIL_LAYER, 'visibility') === 'none') map.setLayoutProperty(TRAIL_LAYER, 'visibility', 'visible')
    // Only repaint the line when it has moved a visible amount.
    if (Math.abs(progress - lastTrail.progress) < 0.0015 && Math.abs(glow - lastTrail.neon) < 0.02) return
    lastTrail = {progress, neon: glow}
    const on = trailColor(glow)
    const off = trailColor(0)
    map.setPaintProperty(
      TRAIL_LAYER,
      'line-gradient',
      progress >= 0.999
        ? ['interpolate', ['linear'], ['line-progress'], 0, on, 1, on]
        : ['interpolate', ['linear'], ['line-progress'], 0, on, progress, on, Math.min(1, progress + 0.0008), off, 1, off],
    )
  }

  /** Puts the marker and the trail where the replay is, at the current brightness. */
  function applyVisuals(frame: ReplayFrame | null) {
    if (!frame || !frame.visible || !lastMarker) {
      layer?.setMarker(null)
      layer?.setTrail(null, 0)
      if (map.getLayer(TRAIL_LAYER)) map.setLayoutProperty(TRAIL_LAYER, 'visibility', 'none')
      deps.fallbackMarker.hide()
      return
    }
    layer?.setTrail(frame.kind === 'flight' ? frame.distanceFraction : null, neon)
    updateRouteTrail(frame, frame.distanceFraction, neon)
    const visible = markerOpacity > 0.01
    if (layer) {
      layer.setMarker(visible ? {...lastMarker, opacity: markerOpacity} : null)
      deps.fallbackMarker.hide()
    } else if (layerFailed) {
      if (visible) deps.fallbackMarker.show(frame)
      else deps.fallbackMarker.hide()
    }
  }

  const smooth01 = (x: number) => {
    const t = Math.min(1, Math.max(0, x))
    return t * t * (3 - 2 * t)
  }

  /** The replay has finished: the neon cools back to the normal colour, then the marker fades away. */
  function startEndFade() {
    endFade = {startedAt: performance.now()}
    if (fadeRaf !== null) return
    const step = () => {
      fadeRaf = null
      if (!endFade || disposed) return
      const seconds = (performance.now() - endFade.startedAt) / 1000
      neon = 1 - smooth01(seconds / NEON_FADE_SECONDS)
      markerOpacity = 1 - smooth01((seconds - MARKER_FADE_DELAY_SECONDS) / MARKER_FADE_SECONDS)
      applyVisuals(replay.getFrame())
      if (seconds < Math.max(NEON_FADE_SECONDS, MARKER_FADE_DELAY_SECONDS + MARKER_FADE_SECONDS) + 0.05) {
        fadeRaf = requestAnimationFrame(step)
      }
    }
    fadeRaf = requestAnimationFrame(step)
  }

  // ---- Follow camera ----

  const follower = new CameraFollower()
  let following = false
  let clampedOff = false
  let followRaf: number | null = null
  let followTs = 0
  let followZoomOffset = 0
  const ZOOM_OFFSET_MIN = -10
  const ZOOM_OFFSET_MAX = 2
  let pinchSpread = 0
  let followZoomHandlers: (() => void) | null = null
  /** The camera is flying in to the start (or flying back): it isn't being steered frame by frame. */
  let introActive = false
  let introPending = false
  /** Chase camera already eased in by `prepareReplay`; skip a second intro on play. */
  let introWarmed = false
  let wasPlaying = false

  const followPadding = (kind: 'flight' | 'route') => {
    const mapHeight = map.getContainer().clientHeight
    const bottomInset = Math.max(0, deps.getBottomInset?.() ?? 0)
    const topChromeInset = Math.max(0, deps.getTopChromeInset?.() ?? 0)
    const desktopInsetLeft = Math.max(0, deps.getDesktopInsetLeft?.() ?? 0)
    const threeD = deps.isThreeD() && !flatFlyover()
    return replayFollowPadding({
      mapHeight,
      topChromeInset,
      bottomInset,
      desktopInsetLeft,
      verticalFocusFraction: replayFocusFraction(kind, threeD),
    })
  }

  const currentPose = (): CameraPose => {
    const c = map.getCenter()
    return {lng: c.lng, lat: c.lat, elevation: map.getCenterElevation(), bearing: map.getBearing(), pitch: map.getPitch(), zoom: map.getZoom()}
  }

  /**
   * How much higher the camera must look from (meters) so that neither the point it looks at nor the camera behind
   * it is under the ground. The camera sits back and above the point, so a flight skimming a hillside would
   * otherwise put it under the slope; the map would then shove it up by cutting the tilt in one go. Raising the
   * look-at height instead lifts the whole camera cleanly.
   */
  function cameraLift(pose: CameraPose): number {
    const latitude = (pose.lat * Math.PI) / 180
    const metersPerPixel = (78271.517 * Math.cos(latitude)) / 2 ** pose.zoom
    const distance = 1.5 * map.getContainer().clientHeight * metersPerPixel // camera to the point it looks at
    const tilt = (pose.pitch * Math.PI) / 180
    const back = distance * Math.sin(tilt)
    const rise = distance * Math.cos(tilt)
    const away = ((pose.bearing + 180) * Math.PI) / 180
    const metersPerDegree = 111_320
    let lift = 0
    // 0 is the point being looked at; 1 is the camera itself.
    for (const fraction of [0, 1 / 3, 2 / 3, 1]) {
      const lat = pose.lat + (back * fraction * Math.cos(away)) / metersPerDegree
      const lng = pose.lng + (back * fraction * Math.sin(away)) / (metersPerDegree * Math.cos(latitude))
      const ground = map.queryTerrainElevation([lng, lat]) ?? 0
      const clearance = fraction === 0 ? 8 : CAMERA_CLEARANCE_METERS
      lift = Math.max(lift, ground + clearance - (pose.elevation + rise * fraction))
    }
    return lift
  }

  function targetPose(frame: ReplayFrame): CameraPose {
    const marker = lastMarker ?? computeMarker(frame, 1 / 60)
    const view = followView(frame.kind, frame.speed, deps.isThreeD())
    const flat = flatFlyover()
    const track = replay.getTrack()
    const zoom = view.zoom + followZoomOffset
    syncFramedFollow(frame, track, zoom)
    let center = framedCenter ?? {lng: frame.lng, lat: frame.lat}
    const bearing = flat ? 0 : lockedFollowBearing ?? craftBearing
    if (!flat && frame.kind === 'flight') {
      const ahead = flightChaseLookAheadMeters(center.lat, zoom, view.pitch)
      center = offsetLngLatMeters(center, bearing, ahead)
    }
    const pose: CameraPose = {
      lng: center.lng,
      lat: center.lat,
      elevation: flat ? marker.ground : frame.kind === 'flight' ? marker.altitude : marker.ground,
      bearing,
      pitch: view.pitch,
      zoom,
    }
    if (flat) return pose
    // Aim a little higher where the ground rises behind the marker, so the camera's smoothing lifts it early.
    return {...pose, elevation: pose.elevation + cameraLift(pose)}
  }

  /** One step of the follow camera; returns where it is heading. Runs in the same frame as the marker moves. */
  function stepFollow(now: number): CameraPose | null {
    const frame = replay.getFrame()
    if (!following || !frame || disposed) return null
    const dt = followTs ? Math.min(0.25, (now - followTs) / 1000) : 1 / 60
    followTs = now
    const target = targetPose(frame)
    const stepped = follower.step(dt, target)
    // Whatever the smoothing says, the camera is never allowed under the ground (a terrain tile that loads late
    // can leave the look-at point underground for a few frames); it just rises, and the smoothing carries on from there.
    const rawLift = cameraLift(stepped)
    const lift = rawLift > 0 ? liftSmooth.next(rawLift, dt) : liftSmooth.next(0, dt)
    const pose = lift > 0.5 ? {...stepped, elevation: stepped.elevation + lift} : stepped
    follower.pose = pose
    map.jumpTo({
      center: [pose.lng, pose.lat],
      elevation: pose.elevation,
      bearing: pose.bearing,
      pitch: pose.pitch,
      zoom: pose.zoom,
      padding: followPadding(frame.kind),
    })
    return target
  }

  /** While paused (after Re-center, or a scrub) the camera still needs a few frames to glide to the marker. */
  function followLoop(now: number) {
    followRaf = null
    if (!following || replay.getState().playing) return
    const target = stepFollow(now)
    if (target && !follower.isSettled(target)) followRaf = requestAnimationFrame(followLoop)
  }

  function nudgeFollowZoom(change: number) {
    followZoomOffset = Math.min(ZOOM_OFFSET_MAX, Math.max(ZOOM_OFFSET_MIN, followZoomOffset + change))
  }

  function enableFollowZoomGestures() {
    if (followZoomHandlers) return
    map.scrollZoom.disable()
    map.touchZoomRotate.disable()
    const node = map.getContainer()
    const onWheel = (event: WheelEvent) => {
      if (!following || !replay.getState().following) return
      event.preventDefault()
      nudgeFollowZoom(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0025))
    }
    const touchSpread = (event: TouchEvent) =>
      Math.hypot(
        event.touches[0]!.clientX - event.touches[1]!.clientX,
        event.touches[0]!.clientY - event.touches[1]!.clientY,
      )
    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 2 || !following || !replay.getState().following) {
        pinchSpread = 0
        return
      }
      const now = touchSpread(event)
      if (pinchSpread > 0) nudgeFollowZoom(Math.log2(now / pinchSpread))
      pinchSpread = now
    }
    const onTouchEnd = () => {
      pinchSpread = 0
    }
    const onNavClick = (event: Event) => {
      if (!following || !replay.getState().following) return
      const target = event.target as HTMLElement | null
      if (!target?.closest('.maplibregl-ctrl-zoom-in, .maplibregl-ctrl-zoom-out')) return
      event.preventDefault()
      event.stopPropagation()
      nudgeFollowZoom(target.closest('.maplibregl-ctrl-zoom-in') ? 0.7 : -0.7)
    }
    node.addEventListener('wheel', onWheel, {passive: false, capture: true})
    node.addEventListener('touchmove', onTouchMove, {passive: true})
    node.addEventListener('touchend', onTouchEnd)
    node.addEventListener('click', onNavClick, true)
    followZoomHandlers = () => {
      node.removeEventListener('wheel', onWheel, true)
      node.removeEventListener('touchmove', onTouchMove)
      node.removeEventListener('touchend', onTouchEnd)
      node.removeEventListener('click', onNavClick, true)
      map.scrollZoom.enable()
      map.touchZoomRotate.enable()
      followZoomOffset = 0
      followZoomHandlers = null
    }
  }

  function startFollow() {
    if (following) return
    following = true
    follower.reset(currentPose())
    // A flight's camera looks at the aircraft, not the ground under it.
    if (!clampedOff) {
      map.setCenterClampedToGround(false)
      clampedOff = true
    }
    enableFollowZoomGestures()
    followTs = 0
    if (!replay.getState().playing) followRaf = requestAnimationFrame(followLoop)
  }

  function stopFollow(restoreClamp = true) {
    following = false
    if (followRaf !== null) cancelAnimationFrame(followRaf)
    followRaf = null
    followZoomHandlers?.()
    if (restoreClamp && clampedOff) {
      map.setCenterClampedToGround(true)
      clampedOff = false
    }
  }

  /**
   * A gliding flight to a camera pose (used to fly in to the start, and to fly back at the end). Flying in aims at
   * the ground under the start (the terrain may still be loading, so a height would be a guess); flying back
   * returns to the exact height the camera had.
   */
  function glideToPose(pose: CameraPose, durationMs: number, exactHeight: boolean, done: () => void) {
    if (exactHeight && !clampedOff) {
      map.setCenterClampedToGround(false)
      clampedOff = true
    }
    const far =
      distanceMeters(map.getCenter().lng, map.getCenter().lat, pose.lng, pose.lat) > 2500 ||
      Math.abs(map.getZoom() - pose.zoom) > 4
    const duration = durationMs
    const camera = {
      center: [pose.lng, pose.lat] as [number, number],
      ...(exactHeight ? {elevation: pose.elevation} : {}),
      bearing: pose.bearing,
      pitch: pose.pitch,
      zoom: pose.zoom,
      duration,
      essential: true,
      padding: followPadding(replay.getFrame()?.kind ?? 'flight'),
    }
    if (duration <= 0) {
      map.jumpTo(camera)
      done()
      return
    }
    map.once('moveend', done)
    // flyTo's default arc zooms out then back in — reads as a double zoom when starting replay.
    if (far) {
      map.flyTo({...camera, curve: 1, minZoom: Math.min(map.getZoom(), pose.zoom)})
    } else {
      map.easeTo(camera)
    }
  }

  const needsIntro = (target: CameraPose) => {
    const c = map.getCenter()
    return (
      Math.abs(map.getZoom() - target.zoom) > 1.2 ||
      distanceMeters(c.lng, c.lat, target.lng, target.lat) > 400 ||
      Math.abs(map.getPitch() - target.pitch) > 15
    )
  }

  function startIntro(target: CameraPose) {
    const c = map.getCenter()
    const km = distanceMeters(c.lng, c.lat, target.lng, target.lat) / 1000
    const ms = Math.min(3400, Math.max(1900, 1500 + Math.abs(map.getZoom() - target.zoom) * 180 + Math.min(km, 20) * 25))
    introActive = true
    replay.hold(ms + 200)
    glideToPose(target, ms, false, () => {
      introActive = false
      introWarmed = true
      const state = replay.getState()
      if (state.visible && state.following && !state.reducedMotion && !returned) startFollow()
    })
  }

  function cancelIntro() {
    if (!introActive) return
    introActive = false
    replay.hold(0)
    map.stop()
  }

  // ---- Coming back ----

  /** Where the camera (and which dimension) was when Play was pressed, to put it back when the replay ends. */
  let returnPoint: {pose: CameraPose; threeD: boolean} | null = null
  /** The camera has been sent back: don't follow the marker again until Play (or a scrub from a fresh start). */
  let returned = false

  const afterExitFlyover = () => {
    if (clampedOff) {
      map.setCenterClampedToGround(true)
      clampedOff = false
    }
    deps.syncBrowseMode()
  }

  /** Closing the card or changing the path while the camera was still following. */
  function leaveFlyover() {
    cancelIntro()
    const point = returnPoint
    returnPoint = null
    if (!point || disposed) {
      stopFollow()
      deps.syncBrowseMode()
      return
    }
    returned = true
    const state = replay.getState()
    const glideBack = state.following && !state.reducedMotion
    stopFollow(!glideBack)
    const target = browsePoseAfterExit(point.pose, deps.isThreeD())
    if (!glideBack) {
      afterExitFlyover()
      return
    }
    glideToPose(target, RETURN_DURATION_MS, true, afterExitFlyover)
  }

  function returnToStart() {
    const point = returnPoint
    returnPoint = null
    if (!point || disposed) return
    returned = true
    const state = replay.getState()
    // Only take the camera back if it was ours (a person who took over keeps what they set up).
    if (!state.following && !state.reducedMotion) {
      deps.syncBrowseMode()
      return
    }
    if (state.reducedMotion || !following) {
      deps.syncBrowseMode()
      return
    }
    // Glide back to where we were, but pitch/bearing match the current 2D/3D toggle.
    stopFollow(false)
    const target = browsePoseAfterExit(point.pose, deps.isThreeD())
    glideToPose(target, RETURN_DURATION_MS, true, afterExitFlyover)
  }

  async function prepareReplay(options: {instant?: boolean} = {}) {
    if (disposed) return
    const frame = replay.getFrame()
    const track = replay.getTrack()
    if (!frame || !track) return
    const instant = options.instant || replay.getState().reducedMotion
    cancelIntro()
    introWarmed = false
    followZoomOffset = 0
    liftSmooth.reset()
    resetFramedFollow()
    const view = followView(frame.kind, frame.speed, deps.isThreeD())
    refreshCourses(frame, track, view.zoom)
    lastMarker = computeMarker(frame, 1 / 60)
    const target = targetPose(frame)
    if (!instant && needsIntro(target)) {
      introActive = true
      await new Promise<void>((resolve) => {
        glideToPose(target, 1600, false, () => {
          introActive = false
          introWarmed = true
          resolve()
        })
      })
    } else if (instant) {
      follower.reset(target)
      map.jumpTo({
        center: [target.lng, target.lat],
        bearing: target.bearing,
        pitch: target.pitch,
        zoom: target.zoom,
        elevation: target.elevation,
        padding: followPadding(frame.kind),
      })
      introWarmed = true
    } else {
      introWarmed = true
    }
    await waitForMapReplayReady(map, [frame.lng, frame.lat], {instant, timeoutMs: 8000})
    layer?.refreshTerrain()
  }

  function evaluateFollow() {
    const state = replay.getState()
    const frame = replay.getFrame()
    const should = Boolean(frame) && state.visible && state.following && !state.reducedMotion && !returned
    if (!should) {
      cancelIntro()
      // Started from 2D: 3D takes a moment to switch on, so the fly-in waits for it.
      if (!state.visible || !state.following || state.reducedMotion) introPending = false
      if (following) stopFollow()
      return
    }
    if (introActive) return
    if (introPending && frame) {
      introPending = false
      if (introWarmed) {
        replay.hold(0)
      } else {
        const target = targetPose(frame)
        if (needsIntro(target)) {
          startIntro(target)
          return
        }
        replay.hold(0)
      }
    }
    if (!following) startFollow()
    else if (followRaf === null && !state.playing) followRaf = requestAnimationFrame(followLoop)
  }

  // ---- Wiring ----

  const onFrame = (frame: ReplayFrame) => {
    const now = performance.now()
    const dt = visualTs ? Math.min(0.25, (now - visualTs) / 1000) : 1 / 60
    visualTs = now

    if (frame.playing && !wasPlaying) {
      returned = false
      if (!returnPoint) returnPoint = {pose: currentPose(), threeD: deps.isThreeD()}
    }
    wasPlaying = frame.playing

    if (!frame.visible) {
      neon = 0
      markerOpacity = 0
      endFade = null
      lastMarker = null
      groundSmooth.reset()
      altitudeSmooth.reset()
      liftSmooth.reset()
      lastReplayT = -1
      applyVisuals(null)
      removeRouteTrail()
      evaluateFollow()
      return
    }

    // The replay jumped somewhere else (a scrub): let the readings go straight there instead of gliding from far away.
    if (lastReplayT >= 0 && Math.abs(frame.t - lastReplayT) > frame.speed * 0.5 + 1) {
      groundSmooth.reset()
      altitudeSmooth.reset()
      framedCenter = {lng: frame.lng, lat: frame.lat}
    }
    lastReplayT = frame.t

    // Playing again, or scrubbing back from the end, cancels the fade-out.
    if (endFade && frame.fraction < 0.995) endFade = null
    if (!endFade) {
      neon = easeToward(neon, 1, dt, 0.12)
      markerOpacity = easeToward(markerOpacity, 1, dt, 0.1)
    }
    const track = replay.getTrack()
    const view = followView(frame.kind, frame.speed, deps.isThreeD())
    refreshCourses(frame, track, view.zoom + followZoomOffset)
    lastMarker = computeMarker(frame, dt)

    if (!layer && !layerFailed) {
      // The 3D layer loads on first need: draw the marker as soon as it's there.
      void ensureLayer().then(() => applyVisuals(replay.getFrame()))
    }
    applyVisuals(frame)

    // The camera takes its step in the same frame as the marker, so they never drift apart.
    evaluateFollow()
    if (following && frame.playing && !introActive) stepFollow(now)
  }

  const unsubscribeFrames = replay.subscribeFrames(onFrame)
  const unsubscribeState = replay.subscribeState(() => {
    const state = replay.getState()
    if (state.playing && !wasPlaying) {
      if (!returnPoint) returnPoint = {pose: currentPose(), threeD: deps.isThreeD()}
      introPending = true
      if (state.following && !state.reducedMotion && !introWarmed) {
        replay.hold(INTRO_WAIT_MS)
      } else if (introWarmed) {
        replay.hold(400)
      }
    }
    if (!state.hasTrack) {
      resetFramedFollow()
      introWarmed = false
      lastMarker = null
      neon = 0
      markerOpacity = 0
      endFade = null
      lastReplayT = -1
      groundSmooth.reset()
      altitudeSmooth.reset()
      applyVisuals(null)
      removeRouteTrail()
      leaveFlyover()
    }
    if (!state.visible && !state.playing && !state.hasTrack) {
      returned = false
    }
    wasPlaying = state.playing
    evaluateFollow()
  })
  const unsubscribeEnded = replay.subscribeEnded(() => {
    startEndFade()
    returnToStart()
  })

  const releaseCamera = (event: {originalEvent?: unknown}) => {
    if (!event.originalEvent) return
    if (following || introActive) replay.releaseCamera()
  }
  map.on('dragstart', releaseCamera)
  map.on('rotatestart', releaseCamera)
  map.on('pitchstart', releaseCamera)
  const container = map.getContainer()
  const onKeyTakeover = () => {
    if (following || introActive) replay.releaseCamera()
  }
  container.addEventListener('keydown', onKeyTakeover, {capture: true, passive: true})
  container.addEventListener('dblclick', onKeyTakeover, {capture: true, passive: true})
  const onTerrainIdle = () => {
    layer?.refreshTerrain()
  }
  const onViewChange = () => scheduleSync()
  map.on('moveend', onViewChange)
  map.on('idle', onTerrainIdle)

  return {
    sync: () => {
      // The flat lines may have just been redrawn (a filter changed): hide the ones that have tubes right away.
      applyLineVisibility()
      scheduleSync(0)
    },
    pickFlight: (x, y, maxPx) => (layer && tubesWanted() ? layer.pick(x, y, maxPx) : null),
    prepareReplay: (options) => prepareReplay(options),
    dispose: () => {
      disposed = true
      if (syncTimer) clearTimeout(syncTimer)
      if (fadeRaf !== null) cancelAnimationFrame(fadeRaf)
      cancelIntro()
      stopFollow()
      removeRouteTrail()
      unsubscribeFrames()
      unsubscribeState()
      unsubscribeEnded()
      map.off('dragstart', releaseCamera)
      map.off('rotatestart', releaseCamera)
      map.off('pitchstart', releaseCamera)
      container.removeEventListener('keydown', onKeyTakeover, true)
      container.removeEventListener('dblclick', onKeyTakeover, true)
      map.off('moveend', onViewChange)
      map.off('idle', onTerrainIdle)
      if (layer && map.getLayer(layer.id)) map.removeLayer(layer.id)
      layer = null
      returnPoint = null
    },
  }
}
