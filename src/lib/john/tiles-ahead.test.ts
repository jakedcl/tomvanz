import {describe, expect, it} from 'vitest'
import {levelsForZoom, positionsAhead, tileOf, tileUrls} from './tiles-ahead'
import type {ReplayTrack} from '@/lib/flyover/replay-track'

const IMG = 'https://x/{z}/{y}/{x}'
const DEM = 'https://d/{z}/{x}/{y}.png'

describe('tiles ahead', () => {
  it('finds the tile a point is in', () => {
    expect(tileOf(0, 0, 1)).toEqual({x: 1, y: 1})
    expect(tileOf(-74, 40.7, 9)).toEqual({x: 150, y: 192})
  })

  it('lists a tile and its neighbours once each, in the right order for each template', () => {
    const one = tileUrls([{lng: 0, lat: 0}], [{template: IMG, z: 2, ring: 0}])
    expect(one).toEqual(['https://x/2/2/2'])
    const ring = tileUrls([{lng: 0, lat: 0}, {lng: 0.0001, lat: 0}], [{template: DEM, z: 3, ring: 1}])
    expect(ring).toHaveLength(9)
    expect(ring).toContain('https://d/3/3/4.png')
  })

  it('wraps across the date line and stops at the poles', () => {
    expect(tileUrls([{lng: 179.99, lat: 0}], [{template: IMG, z: 2, ring: 1}])).toContain('https://x/2/1/0')
    expect(tileUrls([{lng: 0, lat: 85}], [{template: IMG, z: 2, ring: 1}]).every((u) => !u.includes('/-1/'))).toBe(true)
  })

  it('walks the route ahead of the car', () => {
    const points = [0, 1, 2, 3].map((i) => ({t: i * 100, lng: 0.01 * i, lat: 0, height: 0, dist: i * 1113}))
    const track: ReplayTrack = {kind: 'route', points, durationSeconds: 300, lengthMeters: 3339, start: {lng: 0, lat: 0}, sourceT0: 0}
    const ahead = positionsAhead(track, 0, 150, 500)
    expect(ahead.length).toBeGreaterThan(2)
    expect(ahead[0]!.lng).toBeCloseTo(0, 3)
    expect(ahead[ahead.length - 1]!.lng).toBeGreaterThan(0.015)
  })

  it('asks for the sharp tiles near and wider ones under them', () => {
    const level = (l: {template: string; z: number}) => `${l.template === IMG ? 'i' : 'd'}${l.z}`
    expect(levelsForZoom(16.3, IMG, DEM, 11).map(level)).toEqual(['i16', 'i15', 'i14', 'd11', 'i13'])
    expect(levelsForZoom(12, IMG, DEM, 11).map(level)).toEqual(['i12', 'i11', 'i10', 'd11', 'i13'])
    expect(levelsForZoom(5.8, IMG, DEM, 11).map(level)).toEqual(['i5', 'i4', 'i3', 'd5'])
  })
})
