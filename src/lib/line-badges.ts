import type {BunchMember} from './map-bunch'
import {droneRegistry, flightDroneColor} from './pilot'
import {lineCoordinates, type MapData, type TrackDoc} from './sanity/types'
import {trackColor} from './track-color'

/**
 * Zoomed out, a flight or route is smaller than the thickness of its own line. Until it is long enough on screen
 * to read, it gets a round badge instead, and badges that would touch merge into one with a count.
 */
export type BadgeIcon = 'flight' | TrackDoc['activity']

/** One flight or route, placed in world units (0 to 1 across the whole web-mercator map). */
export type BadgeLine = BunchMember & {
  kind: 'flight' | 'track'
  title: string
  icon: BadgeIcon
  color: string
  x: number
  y: number
  /** The longer side of the line's box, in world units. */
  extent: number
}

export type LineBadge = {
  /** Changes only when the badge has to be drawn again. */
  key: string
  lines: BadgeLine[]
  x: number
  y: number
}

/** A line at least this long on screen (px) speaks for itself. */
export const READABLE_LINE_PX = 44

/** World size in pixels at zoom 0 in MapLibre. */
const WORLD_PX = 512

export function toWorld([lng, lat]: [number, number]): [number, number] {
  const sin = Math.sin((lat * Math.PI) / 180)
  return [(lng + 180) / 360, 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)]
}

export function fromWorld(x: number, y: number): [number, number] {
  return [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI]
}

function place(coords: [number, number][]): {x: number; y: number; extent: number} | null {
  if (coords.length < 2) return null
  let west = Infinity
  let east = -Infinity
  let north = Infinity
  let south = -Infinity
  for (const point of coords) {
    const [x, y] = toWorld(point)
    west = Math.min(west, x)
    east = Math.max(east, x)
    north = Math.min(north, y)
    south = Math.max(south, y)
  }
  return {x: (west + east) / 2, y: (north + south) / 2, extent: Math.max(east - west, south - north)}
}

export function badgeLines(data: MapData): BadgeLine[] {
  const registry = droneRegistry(data.drones)
  const lines: BadgeLine[] = []
  for (const flight of data.flights) {
    const at = place(lineCoordinates(flight.path))
    if (!at) continue
    const color = flightDroneColor(flight, registry)
    lines.push({kind: 'flight', id: flight._id, title: flight.title, icon: 'flight', color, ...at})
  }
  for (const track of data.tracks) {
    const at = place(lineCoordinates(track.route))
    if (!at) continue
    const color = trackColor(track.activity)
    lines.push({kind: 'track', id: track._id, title: track.title, icon: track.activity, color, ...at})
  }
  return lines
}

/** The badges to show at a zoom level. No two end up closer than `spacingPx`. */
export function groupBadges(lines: BadgeLine[], zoom: number, spacingPx: number): LineBadge[] {
  const worldPx = WORLD_PX * 2 ** zoom
  const spacing = spacingPx / worldPx
  let groups = lines
    .filter((line) => line.extent * worldPx < READABLE_LINE_PX)
    .map((line) => ({lines: [line], x: line.x, y: line.y}))

  // Joining two groups moves their middle, which can bring it near another one, so repeat until nothing joins.
  for (let joined = true; joined; ) {
    joined = false
    const next: typeof groups = []
    for (const group of groups) {
      const near = next.find((other) => Math.hypot(other.x - group.x, other.y - group.y) < spacing)
      if (!near) {
        next.push(group)
        continue
      }
      const total = near.lines.length + group.lines.length
      near.x = (near.x * near.lines.length + group.x * group.lines.length) / total
      near.y = (near.y * near.lines.length + group.y * group.lines.length) / total
      near.lines = [...near.lines, ...group.lines]
      joined = true
    }
    groups = next
  }

  return groups.map((group) => ({
    ...group,
    key: group.lines
      .map((line) => `${line.kind}:${line.id}`)
      .sort()
      .join('|'),
  }))
}

/** About 600 km at the latitude of New York, in world units. */
const NEARBY = 0.02

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

/**
 * The lines without the odd few on the other side of the country, so fitting the map to them shows where most of
 * them are and not a whole continent.
 */
export function withoutFarAway(lines: BadgeLine[]): BadgeLine[] {
  const x = middle(lines.map((line) => line.x))
  const y = middle(lines.map((line) => line.y))
  const away = (line: BadgeLine) => Math.hypot(line.x - x, line.y - y)
  const sorted = lines.map(away).sort((a, b) => a - b)
  // Nine in ten always count as "most of them".
  const usual = sorted[Math.ceil(sorted.length * 0.9) - 1] ?? 0
  const limit = Math.max(NEARBY, usual * 1.5)
  return lines.filter((line) => away(line) <= limit)
}

const NOUNS: Record<BadgeIcon, string> = {
  flight: 'flights',
  bike: 'bike rides',
  hike: 'hikes',
  run: 'runs',
  other: 'routes',
}

/** What a badge is called for screen readers. */
export function badgeLabel(lines: BadgeLine[]): string {
  const first = lines[0]
  if (!first) return ''
  if (lines.length === 1) return first.title?.trim() || (first.kind === 'flight' ? 'Flight' : 'Route')
  if (lines.every((line) => line.icon === first.icon)) return `${lines.length} ${NOUNS[first.icon]}`
  if (lines.every((line) => line.kind === 'track')) return `${lines.length} routes`
  return `${lines.length} flights and routes`
}

/** The badge's fill: one colour, or a wheel of its lines' colours in proportion. */
export function badgeFill(lines: BadgeLine[]): string {
  const counts = new Map<string, number>()
  for (const line of lines) counts.set(line.color, (counts.get(line.color) ?? 0) + 1)
  if (counts.size === 1) return lines[0]!.color
  let from = 0
  const stops = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([color, count]) => {
      const to = from + (count / lines.length) * 360
      const stop = `${color} ${from.toFixed(1)}deg ${to.toFixed(1)}deg`
      from = to
      return stop
    })
  return `conic-gradient(${stops.join(', ')})`
}
