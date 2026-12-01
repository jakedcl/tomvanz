import {sampleReplay, timeAtDistance, type ReplayTrack} from '@/lib/flyover/replay-track'

export function tileOf(lng: number, lat: number, z: number): {x: number; y: number} {
  const n = 2 ** z
  const rad = (lat * Math.PI) / 180
  const x = Math.floor(((lng + 180) / 360) * n)
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)
  return {x: Math.min(n - 1, Math.max(0, x)), y: Math.min(n - 1, Math.max(0, y))}
}

export type TileLevel = {template: string; z: number; ring: number}

const fill = (template: string, z: number, x: number, y: number) =>
  template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))

/** The tiles around some positions, at each of the levels (a ring of 1 is the tile and its 8 neighbours). */
export function tileUrls(positions: {lng: number; lat: number}[], levels: TileLevel[]): string[] {
  const urls = new Set<string>()
  for (const {lng, lat} of positions) {
    for (const {template, z, ring} of levels) {
      const n = 2 ** z
      const {x, y} = tileOf(lng, lat, z)
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          const tx = x + dx
          const ty = y + dy
          if (ty >= 0 && ty < n) urls.add(fill(template, z, ((tx % n) + n) % n, ty))
        }
      }
    }
  }
  return [...urls]
}

/** Points along the route from `fromT` to `toT` (seconds into the replay), about `stepMeters` apart. */
export function positionsAhead(track: ReplayTrack, fromT: number, toT: number, stepMeters: number): {lng: number; lat: number}[] {
  const startDist = sampleReplay(track, fromT).distanceFraction * track.lengthMeters
  const endDist = Math.min(track.lengthMeters, sampleReplay(track, toT).distanceFraction * track.lengthMeters)
  const out: {lng: number; lat: number}[] = []
  for (let d = startDist; d <= endDist + stepMeters; d += stepMeters) {
    const s = sampleReplay(track, timeAtDistance(track, Math.min(d, track.lengthMeters)))
    out.push({lng: s.lng, lat: s.lat})
  }
  return out
}

/** Which tile levels the camera asks for at a follow zoom: sharp ones near it, wider ones under them. */
export function levelsForZoom(zoom: number, imagery: string, dem: string, demMaxZoom: number): TileLevel[] {
  const near = Math.min(19, Math.max(0, Math.floor(zoom)))
  const levels: TileLevel[] = [
    {template: imagery, z: near, ring: 1},
    {template: imagery, z: Math.max(0, near - 1), ring: 1},
    {template: imagery, z: Math.max(0, near - 2), ring: 1},
    {template: dem, z: Math.min(demMaxZoom, near), ring: 1},
  ]
  // The middle layer only matters once the view is close enough to want it.
  if (near >= 11) levels.push({template: imagery, z: 13, ring: 0})
  const seen = new Set<string>()
  return levels.filter((l) => {
    const key = `${l.template}|${l.z}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
