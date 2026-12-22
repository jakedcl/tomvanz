import {describe, expect, it} from 'vitest'
import {applyMapFilters, emptyMapFilters, resultList, searchMap} from './map-filters'
import {parseSearch, searchItems} from './map-search'
import type {FlightDoc, MapData, PinDoc, TrackDoc} from './sanity/types'

const line = {type: 'LineString' as const, coordinates: '[[-74,41],[-74.1,41.1]]'}
const pin = (_id: string, title: string, at: string, more: Partial<PinDoc> = {}): PinDoc => ({
  _id,
  title,
  at,
  location: {lat: 41, lng: -74},
  ...more,
})
const track = (_id: string, title: string, activity: TrackDoc['activity'], miles: number, more: Partial<TrackDoc> = {}): TrackDoc => ({
  _id,
  title,
  activity,
  distanceMeters: miles * 1609.344,
  startedAt: '2026-07-04T15:00:00Z',
  route: line,
  ...more,
})
const flight = (_id: string, title: string, feet: number, more: Partial<FlightDoc> = {}): FlightDoc => ({
  _id,
  title,
  startedAt: '2026-12-13T18:00:00Z',
  distanceMeters: 1609.344,
  maxHeightMeters: feet / 3.28084,
  aircraft: 'DJI Mavic Air',
  path: line,
  ...more,
})

const data: MapData = {
  name: 'Test',
  pins: [
    pin('killington', 'Killington', '2022-01-09T15:00:00Z', {regions: ['Vermont', 'VT', 'Rutland County', 'Green Mountains']}),
    pin('hunter', 'Hunter', '2026-11-11T15:00:00Z', {regions: ['New York', 'NY', 'Greene County', 'Catskills']}),
    pin('yorktown', 'Yorktown', '2026-10-04T15:00:00Z', {regions: ['New York', 'NY', 'Westchester County']}),
    pin('cats', 'cats', '2021-12-28T15:00:00Z', {regions: ['Florida', 'FL']}),
    pin('parlin', 'Parlin', '2026-12-01T15:00:00Z', {regions: ['New Jersey', 'NJ', 'Middlesex County']}),
    pin('reading', 'Reading', '2021-10-06T15:00:00Z', {regions: ['Pennsylvania', 'PA', 'Berks County']}),
    pin('on-hike', 'IMG 0100', '2026-07-04T16:00:00Z', {routeId: 'dix', regions: ['New York', 'NY', 'Adirondacks']}),
  ],
  tracks: [
    track('dix', 'Dix range', 'hike', 16, {regions: ['New York', 'NY', 'Essex County', 'Adirondacks']}),
    track('century', 'LBI Century', 'bike', 111, {startedAt: '2026-08-29T12:00:00Z', regions: ['New Jersey', 'NJ']}),
    track('short', 'Mt. Pleasant', 'bike', 12, {regions: ['Pennsylvania', 'PA']}),
  ],
  flights: [flight('low', 'Bayonne', 100, {regions: ['New Jersey', 'NJ']}), flight('high', 'Todt Hill', 395, {regions: ['New York', 'NY']})],
}

const NOW = new Date('2026-12-22T17:00:00Z')
const find = (query: string) => {
  const found = searchItems(data, () => true, query, NOW)
  return found && !found.closest ? found.hits.map((hit) => hit.key.replace(/^(pin|track|flight)-/, '')) : []
}

describe('places', () => {
  it('finds things by state, area and abbreviation, not just title', () => {
    expect(find('vermont')).toEqual(['killington'])
    expect(find('catskills')).toEqual(['hunter'])
    expect(find('adirondacks')).toEqual(find('daks'))
    expect(find('daks').sort()).toEqual(['dix', 'on-hike'])
  })

  it('reads a state code as the state', () => {
    expect(find('pa').sort()).toEqual(['reading', 'short'])
  })

  it('does not confuse places with lookalike titles', () => {
    const ranked = searchItems(data, () => true, 'new york', NOW)!.hits
    expect(ranked).toHaveLength(5)
    expect(ranked[0]!.key).toBe('flight-high') // newest, not Yorktown for its "york"
    expect(find('catskills')).not.toContain('cats')
    expect(find('yorktown')).toEqual(['yorktown'])
  })
})

describe('words', () => {
  it('knows other ways to say the same thing', () => {
    expect(find('biking').sort()).toEqual(['century', 'short'])
    expect(find('mount pleasant')).toEqual(['short'])
  })

  it('forgives a typo only when the word matches nothing', () => {
    expect(find('killingtn')).toEqual(['killington'])
    expect(find('hunter')).toEqual(['hunter'])
  })

  it('ignores filler words', () => {
    expect(find('hikes in the adirondacks')).toEqual(['dix', 'on-hike'])
    expect(find('flights by jake').sort()).toEqual(['high', 'low'])
  })
})

describe('dates, sizes and order', () => {
  it('understands dates', () => {
    expect(find('last summer').sort()).toEqual(['century', 'dix', 'on-hike', 'short'])
    expect(find('12/13').sort()).toEqual(['high', 'low'])
    expect(find('last month')).toEqual(['hunter'])
    expect(find('winter 2022')).toEqual(['killington'])
  })

  it('understands distances and heights', () => {
    expect(find('rides over 50 miles')).toEqual(['century'])
    expect(find('20+ mile rides')).toEqual(['century'])
    expect(find('rides under 20 mi')).toEqual(['short'])
    expect(find('flights above 300 ft')).toEqual(['high'])
  })

  it('orders by what was asked', () => {
    expect(find('longest ride')).toEqual(['century', 'short'])
    expect(find('shortest ride')).toEqual(['short', 'century'])
    expect(find('highest flight')[0]).toBe('high')
    expect(find('oldest photo')[0]).toBe('reading')
  })

  it('says "last" of a season still under way means the one before it', () => {
    const inJuly = new Date('2026-07-10T12:00:00Z')
    expect(parseSearch('last summer', inJuly).rules).toHaveLength(1)
    const found = searchItems(data, () => true, 'last summer', inJuly)
    expect(found?.hits).toEqual([])
  })
})

describe('when nothing matches everything', () => {
  it('offers the closest, but not for a word nearly everything matches', () => {
    const close = searchItems(data, () => true, 'hunter hawaii', NOW)
    expect(close?.closest).toBe(true)
    expect(close?.hits.map((hit) => hit.key)).toEqual(['pin-hunter'])
    expect(searchItems(data, () => true, 'photos skiing', NOW)?.hits).toEqual([])
  })

  it('keeps close matches out of the strict filter', () => {
    const state = {...emptyMapFilters, query: 'hunter hawaii'}
    expect(applyMapFilters(data, state).pins).toEqual([])
    expect(searchMap(data, state).shown.pins.map((p) => p._id)).toEqual(['hunter'])
  })
})

it('lists results best match first and names their state', () => {
  const {shown, rank} = searchMap(data, {...emptyMapFilters, query: 'longest ride'})
  const rows = resultList(shown, () => null, data.flights, rank)
  expect(rows.map((row) => row.id)).toEqual(['century', 'short'])
  expect(rows[0]!.region).toBe('New Jersey')
})
