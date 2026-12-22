import {feature} from 'topojson-client'
import type {GeometryCollection, Topology} from 'topojson-specification'
import counties from 'us-atlas/counties-10m.json'
import {lineCoordinates, type MapData} from './sanity/types'

/**
 * Works out where something is from its GPS position (state, borough or county, and areas such as the
 * Adirondacks), so search can find "Vermont" or "Catskills" when the title only says "Killington" or "Hunter".
 * Runs on the server only: the county map is far too big to send to the browser.
 */

type Ring = [number, number][]
type Region = {name: string; bbox: [number, number, number, number]; polygons: Ring[][]}
type Named = {id: string; name: string}

/** Two-digit state code used by the county map → abbreviation. */
const STATE_ABBR: Record<string, string> = Object.fromEntries(
  ('01AL 02AK 04AZ 05AR 06CA 08CO 09CT 10DE 11DC 12FL 13GA 15HI 16ID 17IL 18IN 19IA 20KS 21KY 22LA 23ME 24MD 25MA ' +
    '26MI 27MN 28MS 29MO 30MT 31NE 32NV 33NH 34NJ 35NM 36NY 37NC 38ND 39OH 40OK 41OR 42PA 44RI 45SC 46SD 47TN 48TX ' +
    '49UT 50VT 51VA 53WA 54WV 55WI 56WY 60AS 66GU 69MP 72PR 78VI')
    .split(' ')
    .map((entry) => [entry.slice(0, 2), entry.slice(2)]),
)

/** New York City's counties go by their borough names. */
const BOROUGHS: Record<string, string> = {
  '36005': 'Bronx',
  '36047': 'Brooklyn',
  '36061': 'Manhattan',
  '36081': 'Queens',
  '36085': 'Staten Island',
}

/** Well-known areas, as boxes [west, south, east, north] inside the given states. */
const AREAS: {name: string; states: string[]; boxes: [number, number, number, number][]}[] = [
  {name: 'Adirondacks', states: ['NY'], boxes: [[-75.3, 43.05, -73.35, 44.85]]},
  {name: 'Catskills', states: ['NY'], boxes: [[-75.0, 41.75, -73.93, 42.45]]},
  {name: 'Hudson Valley', states: ['NY'], boxes: [[-74.15, 41.0, -73.5, 42.3]]},
  {name: 'White Mountains', states: ['NH', 'ME'], boxes: [[-72.0, 43.8, -70.8, 44.65]]},
  {name: 'Green Mountains', states: ['VT'], boxes: [[-73.2, 42.73, -72.5, 44.95]]},
  {name: 'Poconos', states: ['PA'], boxes: [[-75.8, 40.8, -74.9, 41.5]]},
  {name: 'Jersey Shore', states: ['NJ'], boxes: [[-74.15, 39.95, -73.9, 40.48], [-74.45, 39.45, -74.0, 39.95], [-75.0, 38.9, -74.3, 39.45]]},
]
const LONG_ISLAND_COUNTIES = ['36059', '36103']

/** Points on a pier, beach or bridge can fall just outside the simplified coastline: take the nearest county. */
const COAST_SLACK_DEG = 0.12

const topology = counties as unknown as Topology<{
  counties: GeometryCollection<{name: string}>
  states: GeometryCollection<{name: string}>
}>

let cached: {counties: (Region & {id: string})[]; stateNames: Map<string, string>} | null = null

function atlas() {
  if (cached) return cached
  const states = feature(topology, topology.objects.states).features
  const stateNames = new Map(states.map((state) => [String(state.id).padStart(2, '0'), state.properties.name]))
  const list = feature(topology, topology.objects.counties).features.flatMap((county) => {
    const {geometry} = county
    if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') return []
    const polygons = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates) as Ring[][]
    const bbox: Region['bbox'] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const [lng, lat] of polygons.flat(2) as unknown as Ring) {
      bbox[0] = Math.min(bbox[0], lng)
      bbox[1] = Math.min(bbox[1], lat)
      bbox[2] = Math.max(bbox[2], lng)
      bbox[3] = Math.max(bbox[3], lat)
    }
    return [{id: String(county.id).padStart(5, '0'), name: county.properties.name, bbox, polygons}]
  })
  cached = {counties: list, stateNames}
  return cached
}

function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i]!
    const [xj, yj] = ring[j]!
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function countyAt(lng: number, lat: number): Named | null {
  const near = atlas().counties.filter(
    ({bbox}) =>
      lng >= bbox[0] - COAST_SLACK_DEG &&
      lng <= bbox[2] + COAST_SLACK_DEG &&
      lat >= bbox[1] - COAST_SLACK_DEG &&
      lat <= bbox[3] + COAST_SLACK_DEG,
  )
  const holding = near.find(({polygons}) =>
    polygons.some(([outer, ...holes]) => inRing(lng, lat, outer!) && !holes.some((hole) => inRing(lng, lat, hole))),
  )
  if (holding) return holding
  let best: Named | null = null
  let bestDistance = COAST_SLACK_DEG
  for (const county of near) {
    for (const [x, y] of county.polygons.flat(2) as unknown as Ring) {
      const distance = Math.hypot((x - lng) * Math.cos((lat * Math.PI) / 180), y - lat)
      if (distance < bestDistance) {
        bestDistance = distance
        best = county
      }
    }
  }
  return best
}

/** Where a point is, state first: `['New York', 'NY', 'Essex County', 'Adirondacks']`. Empty when unknown. */
export function regionsAt(lng: number, lat: number): string[] {
  const canada = lat > 45.02 && lng > -79.5 && lng < -57 ? ['Quebec', 'QC', 'Canada'] : []
  // Quebec's border with New York and Vermont is the 45th parallel; northern Maine lies above it.
  const county = canada.length > 0 && lng < -71.5 ? null : countyAt(lng, lat)
  if (!county) return canada
  const stateId = county.id.slice(0, 2)
  const abbr = STATE_ABBR[stateId]
  const state = atlas().stateNames.get(stateId)
  const borough = BOROUGHS[county.id]
  return [
    ...(state ? [state] : []),
    ...(abbr ? [abbr] : []),
    ...(borough ? [borough, 'New York City', 'NYC'] : [`${county.name} County`]),
    ...(LONG_ISLAND_COUNTIES.includes(county.id) ? ['Long Island'] : []),
    ...AREAS.filter(
      (area) =>
        abbr !== undefined &&
        area.states.includes(abbr) &&
        area.boxes.some(([w, s, e, n]) => lng >= w && lng <= e && lat >= s && lat <= n),
    ).map((area) => area.name),
  ]
}

const LINE_SAMPLES = 12

/** Every region a line passes through, the start's first. */
function regionsAlong(coords: [number, number][]): string[] {
  if (coords.length === 0) return []
  const step = Math.max(1, Math.floor(coords.length / LINE_SAMPLES))
  const found = new Set<string>()
  for (let i = 0; i < coords.length; i += step) {
    for (const region of regionsAt(coords[i]![0], coords[i]![1])) found.add(region)
  }
  return [...found]
}

/** Adds `regions` to every photo, route and flight. */
export function withRegions(data: MapData): MapData {
  return {
    ...data,
    pins: data.pins.map((pin) => ({...pin, regions: regionsAt(pin.location.lng, pin.location.lat)})),
    tracks: data.tracks.map((track) => ({...track, regions: regionsAlong(lineCoordinates(track.route))})),
    // A flight stays within a mile or two of its takeoff.
    flights: data.flights.map((flight) => ({...flight, regions: regionsAlong(lineCoordinates(flight.path).slice(0, 1))})),
  }
}
