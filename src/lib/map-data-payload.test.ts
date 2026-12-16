import {describe, expect, it} from 'vitest'

import {countPathPoints, tightenMapPayload} from './map-data-payload'
import type {MapData} from './sanity/types'

describe('tightenMapPayload', () => {
  it('simplifies dense track and flight paths', () => {
    const dense: [number, number][] = Array.from({length: 100}, (_, i) => [-74 + i * 0.0001, 40.7])
    const data: MapData = {
      name: 'Test',
      tracks: [
        {
          _id: 't1',
          title: 'Loop',
          activity: 'bike',
          route: {type: 'LineString', coordinates: JSON.stringify(dense)},
        },
      ],
      flights: [
        {
          _id: 'f1',
          title: 'Fly',
          startedAt: '2024-01-01',
          path: {type: 'LineString', coordinates: JSON.stringify(dense)},
        },
      ],
      pins: [],
    }
    const before = countPathPoints(data)
    const tight = tightenMapPayload(data)
    const after = countPathPoints(tight)
    expect(before.routes).toBe(100)
    expect(after.routes).toBeLessThan(20)
    expect(after.flights).toBeLessThan(20)
  })
})