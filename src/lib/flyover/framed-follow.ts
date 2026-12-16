import {courseOver, cameraCourseWindow} from '@/lib/flyover/course-windows'
import {distanceMeters, type ReplayTrack} from '@/lib/flyover/replay-track'

export type LngLat = {lng: number; lat: number}

export type ReplayFollowPadding = {
  top: number
  bottom: number
  left: number
  right: number
}

export type ReplayFollowPaddingInput = {
  mapHeight: number
  topChromeInset: number
  bottomInset: number
  desktopInsetLeft?: number
  /**
   * Where the chase target should sit vertically in the open map (below search / above the sheet).
   * 0 is the top of the open area, 1 is the bottom; 0.5 is centered in that band.
   */
  verticalFocusFraction?: number
}

/** Height of the map not covered by search chrome or the detail sheet. */
export function openMapHeight(mapHeight: number, topChromeInset: number, bottomInset: number): number {
  return Math.max(0, mapHeight - topChromeInset - bottomInset)
}

/**
 * Padding for a 3D replay follow camera so the craft sits in the open map, not under chrome or too high in the band.
 * MapLibre centers on the midpoint of the padded viewport; extra top padding shifts the focal point downward.
 */
export function replayFollowPadding(input: ReplayFollowPaddingInput): ReplayFollowPadding {
  const {
    mapHeight,
    topChromeInset,
    bottomInset,
    desktopInsetLeft = 0,
    verticalFocusFraction = 0.56,
  } = input
  const openH = openMapHeight(mapHeight, topChromeInset, bottomInset)
  const focusShift = (2 * verticalFocusFraction - 1) * openH
  return {
    top: Math.max(0, topChromeInset + focusShift),
    bottom: Math.max(0, bottomInset),
    left: Math.max(32, desktopInsetLeft + 16),
    right: 32,
  }
}

/** Vertical focus fraction for flights (elevated craft reads better slightly below map midline). */
export const FLIGHT_REPLAY_FOCUS_FRACTION = 0.58
/** Ground routes and 2D flyover: nearer the vertical center of the open map. */
export const ROUTE_REPLAY_FOCUS_FRACTION = 0.54

export function replayFocusFraction(kind: 'flight' | 'route', threeD: boolean): number {
  if (!threeD) return 0.52
  return kind === 'flight' ? FLIGHT_REPLAY_FOCUS_FRACTION : ROUTE_REPLAY_FOCUS_FRACTION
}

/** Offset a ground point along a compass bearing (forward = bearing direction). */
export function offsetLngLatMeters(point: LngLat, bearingDeg: number, forwardMeters: number): LngLat {
  if (forwardMeters === 0) return point
  const rad = (bearingDeg * Math.PI) / 180
  const latRad = (point.lat * Math.PI) / 180
  const dLat = (Math.cos(rad) * forwardMeters) / 111_320
  const dLng = (Math.sin(rad) * forwardMeters) / (111_320 * Math.cos(latRad))
  return {lng: point.lng + dLng, lat: point.lat + dLat}
}

/**
 * In a pitched chase view, centering the camera on the craft's 3D position leaves the model high in frame.
 * Look slightly ahead along the path so the craft sits lower (classic chase composition).
 */
export function flightChaseLookAheadMeters(lat: number, zoom: number, pitchDeg: number): number {
  const mpp = metersPerPixelAt(lat, zoom)
  const sinPitch = Math.sin((Math.max(12, pitchDeg) * Math.PI) / 180)
  const groundSlack = mpp * 880
  return Math.min(150, Math.max(40, (groundSlack / sinPitch) * 0.075))
}

export function metersPerPixelAt(lat: number, zoom: number): number {
  return (78_271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
}

/** Inner comfort radius: drone can move this far from the framed center before the camera nudges (meters). */
export function followDeadzoneMeters(lat: number, zoom: number, viewportWidthPx: number, marginFraction = 0.22): number {
  const mpp = metersPerPixelAt(lat, zoom)
  return mpp * viewportWidthPx * marginFraction
}

/**
 * When the drone leaves the deadzone, slide the framed center toward it (not all the way — one gentle step per frame).
 */
export function nudgeFramedCenter(
  anchor: LngLat,
  drone: LngLat,
  deadzoneMeters: number,
  pull = 0.42,
): LngLat {
  const dist = distanceMeters(anchor.lng, anchor.lat, drone.lng, drone.lat)
  if (dist <= deadzoneMeters || dist < 1e-6) return anchor
  const move = (dist - deadzoneMeters) * Math.min(1, Math.max(0, pull))
  const t = move / dist
  return {
    lng: anchor.lng + (drone.lng - anchor.lng) * t,
    lat: anchor.lat + (drone.lat - anchor.lat) * t,
  }
}

/** Bearing chosen once at replay start (smooth path direction, not per-frame turns). */
export function initialFollowBearing(track: ReplayTrack, zoom: number, lat: number): number {
  const mpp = metersPerPixelAt(lat, zoom)
  const window = cameraCourseWindow(mpp)
  const atStart = courseOver(track, 0, window)
  if (atStart !== null) return atStart
  const along = courseOver(track, Math.min(track.lengthMeters, window * 2), window)
  if (along !== null) return along
  return courseOver(track, track.lengthMeters * 0.5, window) ?? 0
}