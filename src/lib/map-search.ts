import {MAP_DATE_TIME_ZONE} from './format-map-date'
import {aircraftModelForPin} from './map-item-labels'
import {droneRegistry, resolveFlightPilot, resolvePhotoPilot} from './pilot'
import type {MapData} from './sanity/types'
import {trackMiles} from './track-mileage'

/*
 * How search thinks
 * -----------------
 * 1. Phrases with a meaning are lifted out of the text first: dates ("last summer", "12/13"), distances and
 *    heights ("over 20 miles", "above 300 ft") and orderings ("longest", "oldest"). An item must satisfy these.
 * 2. Every other word must match something about the item: title, note, place, region, type, pilot, drone or date.
 *    Synonyms count ("biking", "daks", "mt"), and a word that matches nothing at all is tried as a typo.
 * 3. Results are ordered by how well they match (a title beats a region), then newest first.
 * If no item matches every word, the ones matching the most telling words are offered as `closest`.
 */

export type SearchHit = {key: string; score: number}
export type SearchOutcome = {
  /** Matching items, best first. */
  hits: SearchHit[]
  /** True when nothing matched every word and these are only the nearest. */
  closest: boolean
}

export const itemKey = (kind: 'pin' | 'track' | 'flight', id: string) => `${kind}-${id}`

const SYNONYMS: string[][] = [
  ['bike', 'bikes', 'biking', 'biked', 'bicycle', 'cycling', 'cycle', 'ride', 'rides', 'riding', 'rode'],
  ['hike', 'hikes', 'hiking', 'hiked', 'trek', 'trail', 'trails'],
  ['run', 'runs', 'running', 'ran', 'jog', 'jogging'],
  ['flight', 'flights', 'flying', 'flew', 'fly'],
  ['drone', 'drones', 'uav', 'quadcopter'],
  ['photo', 'photos', 'pic', 'pics', 'picture', 'pictures', 'image', 'images', 'shots'],
  ['route', 'routes', 'track', 'tracks', 'gpx'],
  ['mount', 'mt', 'mtn', 'mountain', 'mountains'],
  ['saint', 'st'],
  ['adirondacks', 'adirondack', 'daks', 'adk', 'adks', 'dacks'],
  ['catskills', 'catskill'],
  ['poconos', 'pocono'],
  ['philadelphia', 'philly'],
]
const SYNONYMS_OF = new Map(SYNONYMS.flatMap((group) => group.map((word) => [word, group] as const)))

const FILLER = new Set(
  'a an and the in at of on to by from with near around my me show find all i we went where was were for during over under'.split(' '),
)

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const SEASON_OF_MONTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter']

/** Lower case, no accents, punctuation turned into spaces. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

type Field = {
  weight: number
  words: string[]
  /** Only whole words count (counties and state codes, where a partial match would mostly be a coincidence). */
  exact?: boolean
  /** Letters inside a word count too. */
  loose?: boolean
}

type Entry = {
  key: string
  title: string
  regions: string[]
  fields: Field[]
  /** Calendar day in the map's time zone as yyyymmdd, or null when undated. */
  day: number | null
  time: number | null
  miles: number | null
  feet: number | null
}

const dayFormat = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  timeZone: MAP_DATE_TIME_ZONE,
})

function dayNumber(time: number): number {
  const parts = Object.fromEntries(dayFormat.formatToParts(time).map((part) => [part.type, Number(part.value)]))
  return parts.year! * 10000 + parts.month! * 100 + parts.day!
}

const splitWords = (text: string | null | undefined) => normalizeText(text ?? '').split(' ').filter(Boolean)
/** A type of thing, along with every other way to say it. */
const kindWords = (...kinds: string[]) => kinds.flatMap((kind) => SYNONYMS_OF.get(kind) ?? [kind])

function dateWords(day: number | null): string[] {
  if (day === null) return []
  const year = Math.floor(day / 10000)
  const month = Math.floor(day / 100) % 100
  const date = day % 100
  const name = MONTHS[month - 1]!
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, date)).getUTCDay()]!
  const season = SEASON_OF_MONTH[month - 1]!
  return [
    name,
    name.slice(0, 3),
    ...(month === 9 ? ['sept'] : []),
    String(date),
    String(year),
    weekday,
    ...(weekday === 'saturday' || weekday === 'sunday' ? ['weekend'] : []),
    season,
    ...(season === 'fall' ? ['autumn'] : []),
  ]
}

const METERS_PER_MILE = 1609.344
const FEET_PER_METER = 3.28084

function buildIndex(data: MapData): Entry[] {
  const registry = droneRegistry(data.drones)
  const flights = new Map(data.flights.map((flight) => [flight._id, flight]))
  const tracks = new Map(data.tracks.map((track) => [track._id, track]))
  const entry = (
    key: string,
    title: string | undefined,
    at: string | undefined,
    regions: string[] | undefined,
    fields: Field[],
    size: {miles?: number | null; feet?: number | null} = {},
  ): Entry => {
    const parsed = at ? new Date(at).getTime() : NaN
    const time = Number.isNaN(parsed) ? null : parsed
    const day = time === null ? null : dayNumber(time)
    const isExact = (region: string) => region.endsWith(' County') || /^[A-Z]{2}$/.test(region)
    return {
      key,
      title: normalizeText(title ?? ''),
      regions: (regions ?? []).map(normalizeText),
      day,
      time,
      miles: size.miles ?? null,
      feet: size.feet ?? null,
      fields: [
        {weight: 10, words: splitWords(title), loose: true},
        {weight: 6, words: (regions ?? []).filter((region) => !isExact(region)).flatMap(splitWords)},
        {weight: 5, words: (regions ?? []).filter(isExact).flatMap(splitWords), exact: true},
        {weight: 4, words: dateWords(day)},
        ...fields,
      ],
    }
  }
  return [
    ...data.pins.map((pin) => {
      const flight = pin.flightId ? flights.get(pin.flightId) : undefined
      const track = pin.routeId ? tracks.get(pin.routeId) : undefined
      return entry(itemKey('pin', pin._id), pin.title, pin.at, pin.regions, [
        {weight: 6, words: splitWords(pin.note), loose: true},
        {weight: 5, words: pin.isDrone ? ['aerial', ...kindWords('drone', 'photo')] : ['ground', ...kindWords('photo')]},
        {weight: 5, words: pin.isDrone ? splitWords(resolvePhotoPilot(pin, data.flights, registry)) : []},
        {weight: 5, words: pin.isDrone ? splitWords(aircraftModelForPin(pin, data.flights)) : []},
        // What it was taken on.
        {weight: 3, words: [...splitWords(flight?.title), ...splitWords(track?.title)]},
        {weight: 2, words: track ? kindWords(track.activity) : []},
      ])
    }),
    ...data.tracks.map((track) =>
      entry(
        itemKey('track', track._id),
        track.title,
        track.startedAt,
        track.regions,
        [{weight: 8, words: kindWords(track.activity, 'route')}],
        {miles: trackMiles(track)},
      ),
    ),
    ...data.flights.map((flight) =>
      entry(
        itemKey('flight', flight._id),
        flight.title,
        flight.startedAt,
        flight.regions,
        [
          {weight: 8, words: splitWords(flight.place), loose: true},
          {weight: 8, words: kindWords('flight', 'drone')},
          {weight: 5, words: splitWords(resolveFlightPilot(flight, registry))},
          {weight: 5, words: splitWords(flight.aircraft)},
        ],
        {
          miles: flight.distanceMeters != null ? flight.distanceMeters / METERS_PER_MILE : null,
          feet: flight.maxHeightMeters != null ? flight.maxHeightMeters * FEET_PER_METER : null,
        },
      ),
    ),
  ]
}

const indexes = new WeakMap<MapData, Entry[]>()
function indexOf(data: MapData): Entry[] {
  let index = indexes.get(data)
  if (!index) {
    index = buildIndex(data)
    indexes.set(data, index)
  }
  return index
}

type Rule = (entry: Entry) => boolean
type Order = (a: Entry, b: Entry) => number
export type ParsedQuery = {words: string[]; rules: Rule[]; order: Order | null}

const dayOf = (year: number, month: number, date: number) => {
  const value = new Date(Date.UTC(year, month, date))
  return value.getUTCFullYear() * 10000 + (value.getUTCMonth() + 1) * 100 + value.getUTCDate()
}

/** The days [from, to] a phrase such as "last summer" or "this month" means, or null. */
function relativeDays(which: string, unit: string, today: number): [number, number] | null {
  const year = Math.floor(today / 10000)
  const month = (Math.floor(today / 100) % 100) - 1
  const date = today % 100
  const back = which === 'last' ? 1 : 0
  if (unit === 'year') return [dayOf(year - back, 0, 1), dayOf(year - back, 11, 31)]
  if (unit === 'month') return [dayOf(year, month - back, 1), dayOf(year, month - back + 1, 0)]
  if (unit === 'week') {
    const sunday = date - new Date(Date.UTC(year, month, date)).getUTCDay()
    return [dayOf(year, month, sunday - 7 * back), dayOf(year, month, sunday - 7 * back + 6)]
  }
  if (unit === 'weekend') {
    // The Saturday and Sunday most recently begun ("this") or the pair before the current week's ("last").
    const saturday = date - ((new Date(Date.UTC(year, month, date)).getUTCDay() + 1) % 7)
    return [dayOf(year, month, saturday), dayOf(year, month, saturday + 1)]
  }
  const start = {winter: 11, spring: 2, summer: 5, fall: 8, autumn: 8}[unit]
  if (start === undefined) return null
  // The latest one to have begun; "last" means the latest one that is over.
  const season = (y: number): [number, number] => [dayOf(y, start, 1), dayOf(y, start + 3, 0)]
  let y = year
  if (season(y)[0] > today) y -= 1
  if (back && season(y)[1] >= today) y -= 1
  return season(y)
}

const NUMBER = '(\\d+(?:\\.\\d+)?)'
const MORE = 'over|above|more than|longer than|higher than|farther than|at least|>=?'
const LESS = 'under|below|less than|shorter than|lower than|at most|<=?'

/** Newest first; undated last. */
const newestFirst: Order = (a, b) => (b.time ?? -Infinity) - (a.time ?? -Infinity) || 0
const by =
  (value: (entry: Entry) => number, sign: 1 | -1): Order =>
  (a, b) =>
    sign * (value(a) - value(b))

export function parseSearch(query: string, now: Date = new Date()): ParsedQuery {
  let text = ` ${query.toLowerCase().replace(/\s+/g, ' ')} `
  const rules: Rule[] = []
  let order: Order | null = null
  const today = dayNumber(now.getTime())
  const lift = (pattern: RegExp, apply: (match: RegExpMatchArray) => boolean | void) => {
    const match = text.match(pattern)
    if (match && apply(match) !== false) text = text.replace(match[0], ' ')
  }
  const between = (from: number, to: number) => {
    rules.push((entry) => entry.day !== null && entry.day >= from && entry.day <= to)
  }

  const units: [string, 'miles' | 'feet'][] = [
    ['(?:miles?|mi)\\b', 'miles'],
    ["(?:feet|foot|ft)\\b", 'feet'],
  ]
  for (const [unit, size] of units) {
    lift(new RegExp(`(?:\\b|(?=[<>]))(${MORE}|${LESS})? ?${NUMBER} ?(\\+)? ?-?${unit}`), (match) => {
      const amount = Number(match[2])
      const less = match[1] !== undefined && new RegExp(`^(?:${LESS})$`).test(match[1])
      const more = (match[1] !== undefined && !less) || match[3] !== undefined
      rules.push((entry) => {
        const value = entry[size]
        if (value === null) return false
        if (more) return value >= amount
        if (less) return value <= amount
        return Math.abs(value - amount) <= Math.max(amount * 0.15, 0.5)
      })
    })
  }

  lift(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, (match) => {
    const day = Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3])
    between(day, day)
  })
  lift(/(?:^| )(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?= |$)/, (match) => {
    const month = Number(match[1])
    const date = Number(match[2])
    if (month < 1 || month > 12 || date < 1 || date > 31) return false
    const year = match[3] ? Number(match[3].length === 2 ? `20${match[3]}` : match[3]) : null
    rules.push(
      ({day}) =>
        day !== null && day % 10000 === month * 100 + date && (year === null || Math.floor(day / 10000) === year),
    )
  })
  lift(/\b(today|yesterday)\b/, (match) => {
    const back = match[1] === 'yesterday' ? 1 : 0
    const day = dayOf(Math.floor(today / 10000), (Math.floor(today / 100) % 100) - 1, (today % 100) - back)
    between(day, day)
  })
  lift(/\b(last|this|past) (weekend|week|month|year|winter|spring|summer|fall|autumn)\b/, (match) => {
    const range = relativeDays(match[1] === 'this' ? 'this' : 'last', match[2]!, today)
    if (!range) return false
    between(...range)
  })

  lift(/\b(longest|farthest|furthest|shortest)\b/, (match) => {
    rules.push((entry) => entry.miles !== null && entry.miles > 0)
    order = by((entry) => entry.miles ?? 0, match[1] === 'shortest' ? 1 : -1)
  })
  lift(/\b(highest|tallest) (flights?|drones?)\b|\b(flights?|drones?) (highest|tallest)\b/, () => {
    rules.push((entry) => entry.feet !== null)
    order = by((entry) => entry.feet ?? 0, -1)
  })
  lift(/\b(newest|latest|most recent|recent)\b/, () => {
    order = newestFirst
  })
  lift(/\boldest\b/, () => {
    order = by((entry) => entry.time ?? Infinity, 1)
  })

  const all = splitWords(text)
  const meaningful = all.filter((word) => !FILLER.has(word))
  // "all" or "over" on its own is still being typed; only drop filler when something else carries the search.
  const words = meaningful.length > 0 || rules.length > 0 || order ? meaningful : all
  return {words: [...new Set(words)], rules, order}
}

/** Edits (swapped neighbours count once) to turn `a` into `b`, giving up past `limit`. */
function editsWithin(a: string, b: string, limit: number): boolean {
  if (Math.abs(a.length - b.length) > limit) return false
  let before: number[] = []
  let previous = Array.from({length: b.length + 1}, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(previous[j]! + 1, row[j - 1]! + 1, previous[j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, before[j - 2]! + 1)
      row.push(value)
    }
    before = previous
    previous = row
  }
  return previous[b.length]! <= limit
}

/** A word matching more than this share of everything can't be what makes a result "close". */
const TOO_COMMON = 0.35

/** How well one word of the search matches one item: 0 for not at all. */
function wordScore(entry: Entry, word: string, typo: boolean): number {
  const variants = SYNONYMS_OF.get(word) ?? [word]
  const singular = word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : null
  const numeric = /^\d+$/.test(word)
  const typoLimit = word.length >= 8 ? 2 : 1
  let best = 0
  for (const field of entry.fields) {
    let match = 0
    for (const candidate of field.words) {
      if (candidate === word) match = 1
      else if (variants.includes(candidate) || candidate === singular) match = Math.max(match, 0.9)
      else if (field.exact || (numeric && !field.loose)) continue
      else if (candidate.startsWith(word)) match = Math.max(match, 0.7)
      else if (field.loose && word.length >= 3 && candidate.includes(word)) match = Math.max(match, 0.4)
      else if (typo && candidate.length >= 4 && candidate[0] === word[0] && editsWithin(word, candidate, typoLimit))
        match = Math.max(match, 0.5)
      if (match === 1) break
    }
    // "miamibeach" for "miami beach"
    if (match === 0 && field.loose && word.length >= 6 && field.words.length > 1 && field.words.join('').includes(word))
      match = 0.6
    best = Math.max(best, match * field.weight)
  }
  return best
}

/**
 * Searches `within` (what the filter pills currently show). `null` when nothing was typed.
 * The index is built once per `data` and reused for every keystroke.
 */
export function searchItems(
  data: MapData,
  within: (key: string) => boolean,
  query: string,
  now?: Date,
): SearchOutcome | null {
  if (!query.trim()) return null
  const {words, rules, order} = parseSearch(query, now)
  if (words.length === 0 && rules.length === 0 && order === null) return null
  const index = indexOf(data)
  const candidates = index.filter((entry) => within(entry.key) && rules.every((rule) => rule(entry)))
  const phrase = words.join(' ')

  const scores = words.map((word) => {
    const plain = index.map((entry) => wordScore(entry, word, false))
    // Only a word found nowhere is treated as a typo, so "hunter" never drags in near-misses.
    const typo = word.length >= 4 && !/\d/.test(word) && plain.every((score) => score === 0)
    // A state code means the state: "PA" is Pennsylvania, not "Parlin".
    const code = word.length === 2 && index.some((entry) => entry.fields.some((field) => field.exact && field.words.includes(word)))
    return new Map(
      index.map((entry, i) => {
        if (code && !entry.fields.some((field) => field.words.includes(word))) return [entry, 0]
        return [entry, typo ? wordScore(entry, word, true) : plain[i]!]
      }),
    )
  })

  const score = (entry: Entry) => {
    const total = scores.reduce((sum, each) => sum + each.get(entry)!, 0)
    if (phrase && entry.title === phrase) return total + 6
    if (phrase && entry.title.startsWith(phrase)) return total + 3
    // Everything in the place asked for ranks alike, so "new york" isn't led by Yorktown for its "york".
    if (phrase && entry.regions.includes(phrase)) return words.length * 6 + 6
    return total
  }
  const ranked = (entries: Entry[]): SearchHit[] =>
    entries
      .map((entry) => ({entry, score: score(entry)}))
      .sort((a, b) => order?.(a.entry, b.entry) || b.score - a.score || newestFirst(a.entry, b.entry))
      .map((item) => ({key: item.entry.key, score: item.score}))

  const full = candidates.filter((entry) => scores.every((each) => each.get(entry)! > 0))
  if (full.length > 0 || words.length < 2) return {hits: ranked(full), closest: false}

  // Nothing has every word: offer what has the most telling ones. A word most things match ("photo") says nothing.
  const telling = scores.map((each) => {
    const share = index.filter((entry) => each.get(entry)! > 0).length / index.length
    return share > 0 && share <= TOO_COMMON ? -Math.log(share) : 0
  })
  const closeness = new Map(
    candidates.map((entry) => [entry, scores.reduce((sum, each, i) => sum + (each.get(entry)! > 0 ? telling[i]! : 0), 0)]),
  )
  const best = Math.max(0, ...closeness.values())
  if (best === 0) return {hits: [], closest: false}
  return {hits: ranked(candidates.filter((entry) => closeness.get(entry)! >= best - 1e-9)), closest: true}
}
