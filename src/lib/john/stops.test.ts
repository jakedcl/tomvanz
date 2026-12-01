import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {describe, expect, it} from 'vitest'
import {
  buildJohnStops,
  chartRouteDeltaKm,
  chartXToTripMiles,
  JOHN_STOP_GEOCODES,
  MAX_CHART_ROUTE_DELTA_KM,
  MAX_SNAP_OFFSET_METERS,
} from './stops'
import {distanceMeters as routeDistance} from '@/lib/flyover/replay-track'
import {finalePinsRevealed, shouldEnterFinale, visibleStopsAtDistance} from './finale'

const routePath = join(dirname(fileURLToPath(import.meta.url)), '../../../public/john/route.json')
const coords = JSON.parse(readFileSync(routePath, 'utf8')) as [number, number][]

describe('chartX to distance (sanity)', () => {
  it('matches john.html mile mapping at chart ends', () => {
    expect(chartXToTripMiles(60)).toBeCloseTo(0, 5)
    expect(chartXToTripMiles(1058)).toBeCloseTo(1210.5012450617505, 4)
  })
})

describe('john stops geocoded and snapped', () => {
  const stops = buildJohnStops(coords)

  it('has one entry per geocoded stop', () => {
    expect(stops).toHaveLength(JOHN_STOP_GEOCODES.length)
    expect(stops.map((s) => s.letter)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
  })

  it('snaps each place within tolerance of the route', () => {
    for (const stop of stops) {
      expect(stop.snapOffsetMeters).toBeLessThan(MAX_SNAP_OFFSET_METERS)
      expect(distancePointToRouteProxy(coords, stop.placeLng, stop.placeLat)).toBeLessThanOrEqual(stop.snapOffsetMeters + 0.01)
    }
  })

  it('places known landmarks near their geocoded coordinates', () => {
    const c = stops.find((s) => s.letter === 'C')!
    expect(routeDistance(c.placeLng, c.placeLat, -81.97, 36.71)).toBeLessThan(15_000)
    expect(routeDistance(c.placeLng, c.placeLat, -81.9710752, 36.702593)).toBeLessThan(1)
    const d = stops.find((s) => s.letter === 'D')!
    expect(d.placeLat).toBeGreaterThan(34.76)
    expect(d.placeLng).toBeGreaterThan(-85.55)
    expect(d.snapOffsetMeters).toBeLessThan(100)
  })

  it('orders stops A–F along the driven route', () => {
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i]!.distanceMeters).toBeGreaterThan(stops[i - 1]!.distanceMeters)
    }
  })

  it('flags chart-vs-GPX drift within documented band (~35 km systematic)', () => {
    for (const stop of stops) {
      const deltaKm = chartRouteDeltaKm(stop.chartX, stop.distanceMeters)
      expect(deltaKm).toBeLessThan(MAX_CHART_ROUTE_DELTA_KM)
    }
  })
})

function distancePointToRouteProxy(coords: [number, number][], lng: number, lat: number): number {
  let best = Infinity
  for (let i = 0; i < coords.length - 1; i++) {
    const [ax, ay] = coords[i]!
    const [bx, by] = coords[i + 1]!
    const dx = bx - ax
    const dy = by - ay
    const len2 = dx * dx + dy * dy
    let t = len2 ? ((lng - ax) * dx + (lat - ay) * dy) / len2 : 0
    t = Math.max(0, Math.min(1, t))
    const qx = ax + t * dx
    const qy = ay + t * dy
    best = Math.min(best, routeDistance(lng, lat, qx, qy))
  }
  return best
}

describe('stops visible by distance', () => {
  const stops = buildJohnStops(coords)

  it('shows none before the first stop', () => {
    expect(visibleStopsAtDistance(stops, stops[0]!.distanceMeters - 1)).toHaveLength(0)
  })

  it('includes stops at or behind the car', () => {
    const d = stops[2]!.distanceMeters
    const visible = visibleStopsAtDistance(stops, d)
    expect(visible.map((s) => s.letter)).toEqual(['A', 'B', 'C'])
  })
})

describe('finale trigger', () => {
  it('fires at duration end once', () => {
    expect(shouldEnterFinale(100, 100, false)).toBe(true)
    expect(shouldEnterFinale(100, 100, true)).toBe(false)
    expect(shouldEnterFinale(50, 100, false)).toBe(false)
  })

  it('reveals pins in order over time', () => {
    expect(finalePinsRevealed(6, 0)).toBe(1)
    expect(finalePinsRevealed(6, 320)).toBe(2)
    expect(finalePinsRevealed(6, 2000)).toBe(6)
  })
})