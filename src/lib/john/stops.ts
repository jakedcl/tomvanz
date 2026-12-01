import {distanceMeters} from '@/lib/flyover/replay-track'

/** Same constants as the elevation chart scrubber in `public/john.html` (sanity checks only). */
export const ESTIMATED_TRIP_MILES = 1210.5012450617505
export const CHART_X0 = 60
export const CHART_X1 = 1058
const METERS_PER_MILE = 1609.344

export type StopGeocodeRecord = {
  letter: string
  description: string
  chartX: number
  source?: string
  placeLng: number
  placeLat: number
  geocodeMethod: string
  geocodeDetail: string
}

/** Real-world stop coordinates (geocoded) — snapped to the route at runtime. */
export const JOHN_STOP_GEOCODES: StopGeocodeRecord[] = [
  {
    letter: 'A',
    description: 'US‑11 detour off I‑81. Exact stop unknown.',
    chartX: 301.6,
    source: 'https://www.iexitapp.com/map/43/virginia/2014/i-81-south/33464/exit-298',
    placeLng: -78.33225,
    placeLat: 39.007333,
    geocodeMethod: 'published_project_coordinates',
    geocodeDetail:
      'VDOT I-81 Southbound Strasburg Area Widening (PublicInput exhibit): 39°0′26.4″N, 78°19′56.1″W at the I-81 Exit 298 / US-11 interchange. Exact US-11 detour pull-off is unknown.',
  },
  {
    letter: 'B',
    description: 'GPS points cluster beside the store. Listed in the Strava trip note.',
    chartX: 350.4,
    source: 'https://buc-ees.com/locations/',
    placeLng: -78.9265326,
    placeLat: 38.3547349,
    geocodeMethod: 'openstreetmap_nominatim',
    geocodeDetail:
      "OpenStreetMap Nominatim for Buc-ee's, 6500 Buc-ees Boulevard, Mount Crawford, VA 22841 (matches john.html stop label \"Buc-ee's · Mount Crawford, VA\").",
  },
  {
    letter: 'C',
    description: 'GPS points cluster beside Waffle House #2399. First of two reported waffle stops.',
    chartX: 534.8,
    source: 'https://locations.wafflehouse.com/abingdon-va-2399/',
    placeLng: -81.9710752,
    placeLat: 36.702593,
    geocodeMethod: 'openstreetmap_nominatim',
    geocodeDetail: 'OpenStreetMap Nominatim for Waffle House, 150 Cook Street, Abingdon, VA 24210 (address from Waffle House location page).',
  },
  {
    letter: 'D',
    description: 'The route loops through the Pilot lot off I‑59.',
    chartX: 751.3,
    source: 'https://locations.pilotflyingj.com/us/ga/rising-fawn/319-deer-head-cove-rd',
    placeLng: -85.541878,
    placeLat: 34.769699,
    geocodeMethod: 'operator_location_page',
    geocodeDetail: 'Pilot Travel Center #415 location page Coordinates field (319 Deer Head Cove Rd, Rising Fawn, GA).',
  },
  {
    letter: 'E',
    description: 'GPS points cluster by Waffle House #1825 off US‑31. Likely second waffle stop.',
    chartX: 871.8,
    source: 'https://locations.wafflehouse.com/calera-al-1825/',
    placeLng: -86.7488166,
    placeLat: 33.1478847,
    geocodeMethod: 'openstreetmap_nominatim',
    geocodeDetail:
      'OpenStreetMap Nominatim for Waffle House, 5087 US Highway 31, Calera, AL 35040 (address from Waffle House location page).',
  },
  {
    letter: 'F',
    description: 'Gas station on US‑90 in Milligan.',
    chartX: 1031.4,
    source: 'https://www.loc8nearme.com/florida/milligan/sunoco/837950/',
    placeLng: -86.6337492,
    placeLat: 30.7524274,
    geocodeMethod: 'openstreetmap_reverse',
    geocodeDetail:
      'OpenStreetMap amenity=fuel node on US 90 at Milligan, FL (reverse geocode at 30.7524274, -86.6337492); street address 1921 US-90, Baker, FL 32531 from loc8nearme listing.',
  },
]

export type JohnStop = StopGeocodeRecord & {
  /** Distance along the driven GPX polyline at the snapped point. */
  distanceMeters: number
  lng: number
  lat: number
  /** Meters from the geocoded place to the snapped point on the route. */
  snapOffsetMeters: number
  chartTripMiles: number
}

export type SnapResult = {
  lng: number
  lat: number
  distanceMeters: number
  snapOffsetMeters: number
}

/** Horizontal chart position → along-trip distance (john.html scrubber; sanity check only). */
export function chartXToDistanceMeters(chartX: number): number {
  const clamped = Math.min(CHART_X1, Math.max(CHART_X0, chartX))
  const miles = ((clamped - CHART_X0) / (CHART_X1 - CHART_X0)) * ESTIMATED_TRIP_MILES
  return miles * METERS_PER_MILE
}

export function chartXToTripMiles(chartX: number): number {
  return chartXToDistanceMeters(chartX) / METERS_PER_MILE
}

/** Chart vs GPX distance gap (km), for sanity warnings. */
export function chartRouteDeltaKm(chartX: number, routeDistanceMeters: number): number {
  const chartMeters = chartXToDistanceMeters(chartX)
  return Math.abs(chartMeters - routeDistanceMeters) / 1000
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

/** Nearest point on the route polyline to a geocoded place. */
export function snapPlaceToRoute(coords: [number, number][], placeLng: number, placeLat: number): SnapResult {
  let snapOffsetMeters = Infinity
  let lng = placeLng
  let lat = placeLat
  let distanceMetersAlong = 0
  let cum = 0
  for (let i = 0; i < coords.length - 1; i++) {
    const ax = coords[i]![0]
    const ay = coords[i]![1]
    const bx = coords[i + 1]![0]
    const by = coords[i + 1]![1]
    const segLen = distanceMeters(ax, ay, bx, by)
    const off = distancePointToSegment(placeLng, placeLat, ax, ay, bx, by)
    if (off.distance < snapOffsetMeters) {
      snapOffsetMeters = off.distance
      lng = off.lng
      lat = off.lat
      distanceMetersAlong = cum + off.t * segLen
    }
    cum += segLen
  }
  return {lng, lat, distanceMeters: distanceMetersAlong, snapOffsetMeters: snapOffsetMeters === Infinity ? 0 : snapOffsetMeters}
}

/** Build stops by snapping each geocoded place onto the driven route. */
export function buildJohnStops(coords: [number, number][]): JohnStop[] {
  return JOHN_STOP_GEOCODES.map((def) => {
    const snapped = snapPlaceToRoute(coords, def.placeLng, def.placeLat)
    return {
      ...def,
      ...snapped,
      chartTripMiles: chartXToTripMiles(def.chartX),
    }
  })
}

function distancePointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): {lng: number; lat: number; distance: number; t: number} {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  if (len2 === 0) {
    return {lng: ax, lat: ay, distance: distanceMeters(px, py, ax, ay), t: 0}
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  const qx = ax + t * dx
  const qy = ay + t * dy
  return {lng: qx, lat: qy, distance: distanceMeters(px, py, qx, qy), t}
}

/** Shortest distance from a point to any segment of the route (meters). */
export function distancePointToRoute(coords: [number, number][], lng: number, lat: number): number {
  let best = Infinity
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i]!
    const b = coords[i + 1]!
    best = Math.min(best, distancePointToSegment(lng, lat, a[0], a[1], b[0], b[1]).distance)
  }
  return best
}

export const MAX_SNAP_OFFSET_METERS = 5_000
export const MAX_CHART_ROUTE_DELTA_KM = 50