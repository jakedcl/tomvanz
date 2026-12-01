import {distanceMeters} from '@/lib/flyover/replay-track'

/** Same constants as the elevation chart scrubber in `public/john.html`. */
export const ESTIMATED_TRIP_MILES = 1210.5012450617505
export const CHART_X0 = 60
export const CHART_X1 = 1058
const METERS_PER_MILE = 1609.344

export type JohnStopRaw = {
  letter: string
  description: string
  chartX: number
  source?: string
}

/** Stop letters A–F from `public/john.html` (descriptions unchanged). */
export const JOHN_STOP_DEFS: JohnStopRaw[] = [
  {
    letter: 'A',
    description: 'US‑11 detour off I‑81. Exact stop unknown.',
    chartX: 301.6,
    source: 'https://www.iexitapp.com/map/43/virginia/2014/i-81-south/33464/exit-298',
  },
  {
    letter: 'B',
    description: 'GPS points cluster beside the store. Listed in the Strava trip note.',
    chartX: 350.4,
    source: 'https://buc-ees.com/locations/',
  },
  {
    letter: 'C',
    description: 'GPS points cluster beside Waffle House #2399. First of two reported waffle stops.',
    chartX: 534.8,
    source: 'https://locations.wafflehouse.com/abingdon-va-2399/',
  },
  {
    letter: 'D',
    description: 'The route loops through the Pilot lot off I‑59.',
    chartX: 751.3,
    source: 'https://locations.pilotflyingj.com/us/ga/rising-fawn/319-deer-head-cove-rd',
  },
  {
    letter: 'E',
    description: 'GPS points cluster by Waffle House #1825 off US‑31. Likely second waffle stop.',
    chartX: 871.8,
    source: 'https://locations.wafflehouse.com/calera-al-1825/',
  },
  {
    letter: 'F',
    description: 'Gas station on US‑90 in Milligan.',
    chartX: 1031.4,
    source: 'https://www.loc8nearme.com/florida/milligan/sunoco/837950/',
  },
]

export type JohnStop = JohnStopRaw & {
  /** Distance along the trip chart axis, meters (from estimated miles, not re-derived from route length). */
  distanceMeters: number
  lng: number
  lat: number
}

/** Horizontal chart position → along-trip distance, matching john.html: `((x - X0) / (X1 - X0)) * estimatedTripMiles`. */
export function chartXToDistanceMeters(chartX: number): number {
  const clamped = Math.min(CHART_X1, Math.max(CHART_X0, chartX))
  const miles = ((clamped - CHART_X0) / (CHART_X1 - CHART_X0)) * ESTIMATED_TRIP_MILES
  return miles * METERS_PER_MILE
}

export function chartXToTripMiles(chartX: number): number {
  return chartXToDistanceMeters(chartX) / METERS_PER_MILE
}

/** Cumulative distance at each vertex of the route polyline. */
export function cumulativeRouteDistances(coords: [number, number][]): number[] {
  const cum: number[] = [0]
  let total = 0
  for (let i = 1; i < coords.length; i++) {
    const step = distanceMeters(coords[i - 1]![0], coords[i - 1]![1], coords[i]![0], coords[i]![1])
    if (step === 0) {
      cum.push(total)
      continue
    }
    total += step
    cum.push(total)
  }
  return cum
}

/** Position on the route polyline at `meters` from the start (linear along segments). */
export function positionAtRouteDistance(coords: [number, number][], cumDist: number[], meters: number): {lng: number; lat: number} {
  const target = Math.min(cumDist[cumDist.length - 1] ?? 0, Math.max(0, meters))
  let lo = 0
  let hi = cumDist.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (cumDist[mid]! <= target) lo = mid
    else hi = mid - 1
  }
  const a = coords[lo]!
  const b = coords[lo + 1] ?? a
  const segStart = cumDist[lo]!
  const segEnd = cumDist[lo + 1] ?? segStart
  const span = segEnd - segStart
  const k = span > 0 ? (target - segStart) / span : 0
  return {lng: a[0] + (b[0] - a[0]) * k, lat: a[1] + (b[1] - a[1]) * k}
}

/** Map chart stops onto the driven route. Distances use the chart mile scale; lng/lat come from the GPX polyline at that distance (clamped to route length). */
export function buildJohnStops(coords: [number, number][]): JohnStop[] {
  const cum = cumulativeRouteDistances(coords)
  return JOHN_STOP_DEFS.map((def) => {
    const distanceMeters = chartXToDistanceMeters(def.chartX)
    const {lng, lat} = positionAtRouteDistance(coords, cum, distanceMeters)
    return {...def, distanceMeters, lng, lat}
  })
}

/** Shortest distance from a point to any segment of the route (meters). */
export function distancePointToRoute(coords: [number, number][], lng: number, lat: number): number {
  let best = Infinity
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]!
    const b = coords[i + 1]!
    best = Math.min(best, distancePointToSegment(lng, lat, a[0], a[1], b[0], b[1]))
  }
  return best
}

function distancePointToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return distanceMeters(px, py, ax, ay)
  let t = ((px - ax) * dx + (py - ay) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  const qx = ax + t * dx
  const qy = ay + t * dy
  return distanceMeters(px, py, qx, qy)
}