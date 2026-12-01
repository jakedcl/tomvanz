import {describe, expect, it} from 'vitest'
import {cameraCourseWindow, carCourseWindow, courseOver} from './course'
import type {ReplayTrack} from '@/lib/flyover/replay-track'

// A road that zigzags north-east / north-west every ~1.1 km, heading north overall.
const zig = (): ReplayTrack => {
  const points = Array.from({length: 21}, (_, i) => ({t: i * 10, lng: (i % 2 ? 0.004 : 0), lat: i * 0.01, height: 0, dist: i * 1113}))
  return {kind: 'route', points, durationSeconds: 200, lengthMeters: 20 * 1113, start: {lng: 0, lat: 0}, sourceT0: 0}
}

describe('course over a window', () => {
  it('follows each bend with a short window', () => {
    const t = zig()
    const a = courseOver(t, 1500, 500)!
    const b = courseOver(t, 2600, 500)!
    expect(Math.abs(a - b)).toBeGreaterThan(5)
  })

  it('settles on the general heading with a long window', () => {
    const t = zig()
    const headings = [4000, 8000, 12000].map((m) => courseOver(t, m, 6000)!)
    for (const h of headings) expect(Math.min(h, 360 - h)).toBeLessThan(3)
  })

  it('has no heading when there is nowhere to look', () => {
    const t = zig()
    expect(courseOver({...t, lengthMeters: 0, points: [{...t.points[0]!}, {...t.points[0]!, t: 1}]}, 0, 100)).toBeNull()
  })

  it('looks further the further out the camera is', () => {
    expect(cameraCourseWindow(0.1)).toBe(150)
    expect(cameraCourseWindow(1000)).toBe(300_000)
    expect(cameraCourseWindow(5000)).toBe(400_000)
    expect(carCourseWindow(0.1)).toBe(15)
    expect(carCourseWindow(100)).toBe(6000)
  })
})
