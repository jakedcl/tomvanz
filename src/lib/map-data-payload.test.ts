import {describe, expect, it} from 'vitest'

import {countPathPoints, routeReplayDurationSeconds, tightenMapPayload, trackReplayPathCoordinates} from './map-data-payload'
import {prepareRouteDisplayFields} from './simplify-route'
import {lineCoordinates, type MapData} from './sanity/types'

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

  it('does not change replay duration when detail uses display path, not tightened map lines', () => {
    const dense: [number, number][] = Array.from({length: 400}, (_, i) => {
      const t = i / 400
      return [-105.08 + Math.sin(t * 40) * 0.002, 38.85 + t * 0.012]
    })
    const {displayCoordinates} = prepareRouteDisplayFields(dense)
    const track = {
      _id: 'hike1',
      title: 'Switchbacks',
      activity: 'hike' as const,
      route: {type: 'LineString' as const, coordinates: JSON.stringify(dense)},
      displayCoordinates,
      distanceMeters: 3000,
    }
    const replayPath = trackReplayPathCoordinates(track)
    const durationBeforeTighten = routeReplayDurationSeconds(replayPath, track.activity)

    const data: MapData = {name: 'Test', tracks: [track], flights: [], pins: []}
    const tight = tightenMapPayload(data)
    const mapPath = lineCoordinates(tight.tracks[0]!.route)
    const durationFromMapPayload = routeReplayDurationSeconds(mapPath, track.activity)

    expect(durationBeforeTighten).toBeGreaterThan(0)
    expect(durationFromMapPayload).not.toBe(durationBeforeTighten)
    expect(routeReplayDurationSeconds(replayPath, track.activity)).toBe(durationBeforeTighten)
  })
})