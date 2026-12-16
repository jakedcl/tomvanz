import {describe, expect, it} from 'vitest'
import {
  displayFlightPoints,
  flightPathAltitudes,
  pathMarkerSeparationMeters,
  sampleFlightPath3D,
} from './flight-path-display'
import type {Point3} from './track3d'

const line: Point3[] = [
  [-75, 40, 0],
  [-75.001, 40, 30],
  [-75.002, 40, 60],
  [-75.003, 40, 40],
]

describe('drone on drawn flight path', () => {
  const smoothed = displayFlightPoints(line)
  const altitudes = flightPathAltitudes(smoothed, 100, 1.4)

  it('matches the interpolated path point within 0.5 m at several fractions', () => {
    for (const f of [0, 0.15, 0.5, 0.85, 1]) {
      const sample = sampleFlightPath3D(smoothed, altitudes, f)!
      const marker = {lng: sample.lng, lat: sample.lat, altitude: sample.altitude}
      expect(pathMarkerSeparationMeters(sample, marker)).toBeLessThan(0.5)
    }
  })

  it('flags misaligned markers', () => {
    const sample = sampleFlightPath3D(smoothed, altitudes, 0.5)!
    const bad = {lng: sample.lng, lat: sample.lat, altitude: sample.altitude + 5}
    expect(pathMarkerSeparationMeters(sample, bad)).toBeGreaterThan(0.5)
  })
})