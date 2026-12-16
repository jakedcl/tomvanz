import type {Point3} from './track3d'

/**
 * Gentle moving average on height-above-takeoff so tubes don't zig-zag vertically between GPS samples.
 * Longitude and latitude are unchanged.
 */
export function smoothRelativeHeights(points: Point3[], radius = 2): Point3[] {
  if (points.length < 3 || radius < 1) return points
  const out: Point3[] = []
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i]!
    let sum = 0
    let count = 0
    for (let j = Math.max(0, i - radius); j <= Math.min(points.length - 1, i + radius); j += 1) {
      sum += points[j]![2]
      count += 1
    }
    out.push([p[0], p[1], sum / count])
  }
  return out
}