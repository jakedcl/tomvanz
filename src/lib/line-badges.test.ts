import {describe, expect, it} from 'vitest'

import {badgeFill, badgeLabel, badgeLines, fromWorld, groupBadges, toWorld, withoutFarAway, type BadgeLine} from './line-badges'
import type {MapData} from './sanity/types'

const line = (id: string, lng: number, lat: number, extra: Partial<BadgeLine> = {}): BadgeLine => {
  const [x, y] = toWorld([lng, lat])
  return {kind: 'flight', id, title: id, icon: 'flight', color: '#d97706', x, y, extent: 0.000001, ...extra}
}

describe('line badges', () => {
  it('converts to world units and back', () => {
    const [lng, lat] = fromWorld(...toWorld([-73.9, 40.7]))
    expect(lng).toBeCloseTo(-73.9)
    expect(lat).toBeCloseTo(40.7)
  })

  it('merges neighbours when zoomed out and splits them when zoomed in', () => {
    const lines = [line('a', -73.9, 40.7), line('b', -74.0, 40.75), line('c', -80, 26)]
    const far = groupBadges(lines, 4, 38)
    expect(far.map((badge) => badge.lines.length).sort()).toEqual([1, 2])
    expect(groupBadges(lines, 12, 38)).toHaveLength(3)
  })

  it('never leaves two badges closer than the spacing', () => {
    const lines = Array.from({length: 40}, (_, i) => line(`l${i}`, -75 + (i % 8) * 0.7, 40 + Math.floor(i / 8) * 0.6))
    const badges = groupBadges(lines, 5, 38)
    const px = 512 * 2 ** 5
    for (const a of badges) {
      for (const b of badges) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y) * px).toBeGreaterThanOrEqual(38)
      }
    }
    expect(badges.flatMap((badge) => badge.lines)).toHaveLength(40)
  })

  it('drops a badge once its line is long enough to read', () => {
    const lines = [line('ride', -74, 40.7, {extent: 0.0005})]
    expect(groupBadges(lines, 5, 38)).toHaveLength(1)
    expect(groupBadges(lines, 9, 38)).toHaveLength(0)
  })

  it('skips lines without a path and keeps the pill colours', () => {
    const data = {
      name: '',
      pins: [],
      flights: [],
      tracks: [
        {_id: 't', title: 'Loop', activity: 'hike', route: {type: 'LineString', coordinates: [[-74, 41], [-74.1, 41.1]]}},
        {_id: 'empty', title: 'Empty', activity: 'bike', route: {type: 'LineString', coordinates: []}},
      ],
    } as unknown as MapData
    expect(badgeLines(data)).toMatchObject([{kind: 'track', id: 't', icon: 'hike', color: '#2d6a4f'}])
  })

  it('leaves out only a few very distant lines', () => {
    const home = Array.from({length: 30}, (_, i) => line(`h${i}`, -74 + (i % 5) * 0.2, 40.7 + (i % 7) * 0.5))
    const away = [line('la', -118, 34), line('sf', -122, 37.8)]
    expect(withoutFarAway([...home, ...away])).toHaveLength(30)
    // Split between two coasts: both count.
    const west = Array.from({length: 15}, (_, i) => line(`w${i}`, -118, 34 + i * 0.1))
    expect(withoutFarAway([...home, ...west])).toHaveLength(45)
    expect(withoutFarAway([])).toEqual([])
  })

  it('names and colours groups', () => {
    const flight = line('Pier', -74, 40)
    const hike = line('Manitou', -74, 40, {kind: 'track', icon: 'hike', color: '#2d6a4f'})
    const bike = line('Ride', -74, 40, {kind: 'track', icon: 'bike', color: '#1874a5'})
    expect(badgeLabel([hike])).toBe('Manitou')
    expect(badgeLabel([flight, flight])).toBe('2 flights')
    expect(badgeLabel([hike, bike])).toBe('2 routes')
    expect(badgeLabel([hike, flight])).toBe('2 flights and routes')
    expect(badgeFill([hike, hike])).toBe('#2d6a4f')
    expect(badgeFill([hike, bike])).toContain('conic-gradient(#2d6a4f 0.0deg 180.0deg')
  })
})
