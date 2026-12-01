import {readFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {describe, expect, it} from 'vitest'
import {chartXToDistanceMeters, chartXToTripMiles, buildJohnStops, distancePointToRoute, JOHN_STOP_DEFS} from './stops'
import {finalePinsRevealed, shouldEnterFinale, visibleStopsAtDistance} from './finale'

const routePath = join(dirname(fileURLToPath(import.meta.url)), '../../../public/john/route.json')
const coords = JSON.parse(readFileSync(routePath, 'utf8')) as [number, number][]

describe('chartX to distance', () => {
  it('matches john.html mile mapping at chart ends', () => {
    expect(chartXToTripMiles(60)).toBeCloseTo(0, 5)
    expect(chartXToTripMiles(1058)).toBeCloseTo(1210.5012450617505, 4)
  })

  it('maps stop A chart position to ~293 trip miles', () => {
    expect(chartXToTripMiles(301.6)).toBeCloseTo(293.04, 1)
    expect(chartXToDistanceMeters(301.6)).toBeCloseTo(471607, -1)
  })
})

describe('john stops on route', () => {
  const stops = buildJohnStops(coords)

  it('has one entry per defined stop', () => {
    expect(stops).toHaveLength(JOHN_STOP_DEFS.length)
    expect(stops.map((s) => s.letter)).toEqual(['A', 'B', 'C', 'D', 'E', 'F'])
  })

  it('places each stop on the route polyline', () => {
    for (const stop of stops) {
      expect(distancePointToRoute(coords, stop.lng, stop.lat)).toBeLessThan(1)
    }
  })

  it('orders stops by distance along the trip', () => {
    for (let i = 1; i < stops.length; i++) {
      expect(stops[i]!.distanceMeters).toBeGreaterThan(stops[i - 1]!.distanceMeters)
    }
  })
})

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