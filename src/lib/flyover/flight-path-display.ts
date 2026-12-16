import {smoothRelativeHeights} from './path-heights'
import type {Point3} from './track3d'

export const FLIGHT_PATH_HEIGHT_RADIUS = 3

/** Smoothed heights for drawing — shared by tubes and the replay drone. */
export function displayFlightPoints(points: Point3[]): Point3[] {
  return smoothRelativeHeights(points, FLIGHT_PATH_HEIGHT_RADIUS)
}

/**
 * Altitude in drawn meters (same as the tube centre line). No per-point terrain clamp — that was creating
 * vertical "drop" segments between samples.
 */
export function flightPathAltitudes(
  smoothed: Point3[],
  takeoffElevation: number,
  exaggeration: number,
): number[] {
  return smoothed.map(([, , height]) => takeoffElevation + exaggeration * Math.max(0, height))
}

export type FlightPathSample3D = {
  lng: number
  lat: number
  altitude: number
  /** Fraction 0–1 along horizontal path length. */
  alongFraction: number
}

/** Horizontal path length in meters (same basis as tube `aAlong`). */
export function horizontalPathLength(smoothed: Point3[]): number {
  if (smoothed.length < 2) return 0
  let total = 0
  for (let i = 1; i < smoothed.length; i += 1) {
    const a = smoothed[i - 1]!
    const b = smoothed[i]!
    total += horizontalMeters(a[0], a[1], b[0], b[1])
  }
  return total
}

function horizontalMeters(lng0: number, lat0: number, lng1: number, lat1: number): number {
  const cosLat = Math.cos((lat0 * Math.PI) / 180)
  const dx = (lng1 - lng0) * 111_320 * cosLat
  const dy = (lat1 - lat0) * 111_320
  return Math.hypot(dx, dy)
}

/**
 * Point on the smoothed flight path at `distanceFraction` (0–1 by horizontal distance). Used so the drone
 * sits on the same line as the tube geometry.
 */
export function sampleFlightPath3D(
  smoothed: Point3[],
  altitudes: number[],
  distanceFraction: number,
): FlightPathSample3D | null {
  if (smoothed.length === 0 || altitudes.length !== smoothed.length) return null
  const f = Math.min(1, Math.max(0, distanceFraction))
  const total = horizontalPathLength(smoothed)
  if (total <= 0 || smoothed.length === 1) {
    const p = smoothed[0]!
    return {lng: p[0], lat: p[1], altitude: altitudes[0]!, alongFraction: 0}
  }
  const target = f * total
  let covered = 0
  for (let i = 1; i < smoothed.length; i += 1) {
    const a = smoothed[i - 1]!
    const b = smoothed[i]!
    const seg = horizontalMeters(a[0], a[1], b[0], b[1])
    if (covered + seg >= target) {
      const t = seg > 0 ? (target - covered) / seg : 0
      const lng = a[0] + (b[0] - a[0]) * t
      const lat = a[1] + (b[1] - a[1]) * t
      const alt = altitudes[i - 1]! + (altitudes[i]! - altitudes[i - 1]!) * t
      return {lng, lat, altitude: alt, alongFraction: f}
    }
    covered += seg
  }
  const last = smoothed.length - 1
  const p = smoothed[last]!
  return {lng: p[0], lat: p[1], altitude: altitudes[last]!, alongFraction: 1}
}

/** 3D separation in meters between a sample and a marker pose (for tests). */
export function pathMarkerSeparationMeters(
  sample: FlightPathSample3D,
  marker: {lng: number; lat: number; altitude: number},
): number {
  const cosLat = Math.cos((sample.lat * Math.PI) / 180)
  const dx = (marker.lng - sample.lng) * 111_320 * cosLat
  const dy = (marker.lat - sample.lat) * 111_320
  const dz = marker.altitude - sample.altitude
  return Math.hypot(dx, dy, dz)
}