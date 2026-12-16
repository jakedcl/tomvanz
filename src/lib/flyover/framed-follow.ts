import {courseOver, cameraCourseWindow} from '@/lib/flyover/course-windows'
import {distanceMeters, type ReplayTrack} from '@/lib/flyover/replay-track'

export type LngLat = {lng: number; lat: number}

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