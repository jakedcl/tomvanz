import {describe, expect, it} from 'vitest'
import {
  coverPhotoForFlight,
  latestStripItems,
  mainChipFromState,
  stateFromMainChip,
  stripItemsForResults,
  toggleMapSubChip,
} from './map-chip-filters'
import {applyMapFilters, emptyMapFilters, filterOptions} from './map-filters'
import type {MapData} from './sanity/types'

const data: MapData = {
  name: 'test',
  flights: [
    {
      _id: 'f1',
      title: 'Sky',
      path: {type: 'LineString', coordinates: '[[0,0],[1,1]]'},
      startedAt: '2025-01-02T00:00:00Z',
    },
  ],
  pins: [
    {
      _id: 'p-cover',
      title: 'Cover',
      flightId: 'f1',
      location: {lat: 0, lng: 0},
      photo: {asset: {_ref: 'img-cover'}},
      at: '2025-01-02T01:00:00Z',
    },
    {
      _id: 'p-loose',
      title: 'Loose',
      location: {lat: 1, lng: 1},
      photo: {asset: {_ref: 'img-loose'}},
      at: '2025-01-01T00:00:00Z',
    },
  ],
  tracks: [
    {
      _id: 't1',
      title: 'Hike',
      activity: 'hike',
      route: {type: 'LineString', coordinates: '[[0,0],[1,1]]'},
      photo: {asset: {_ref: 'img-track'}},
      startedAt: '2025-01-03T00:00:00Z',
    },
  ],
  drones: [],
}

describe('mainChipFromState', () => {
  it('reads all when nothing is on', () => {
    expect(mainChipFromState(emptyMapFilters)).toBe('all')
  })

  it('reads flights when only flights route kind is on', () => {
    expect(
      mainChipFromState({
        ...emptyMapFilters,
        routes: true,
        routeKinds: ['flights'],
      }),
    ).toBe('flights')
  })
})

describe('stateFromMainChip', () => {
  const options = filterOptions(data)

  it('flights chip sets routes and flights kind', () => {
    const next = stateFromMainChip('flights', options)
    expect(next.routes).toBe(true)
    expect(next.routeKinds).toEqual(['flights'])
    expect(next.photos).toBe(false)
  })

  it('routes chip starts with no sub-chips selected', () => {
    const state = stateFromMainChip('routes', options)
    expect(state.routeKinds).toEqual([])
    expect(mainChipFromState(state)).toBe('routes')
  })

  it('clearing every route sub-chip stays on routes', () => {
    let state = stateFromMainChip('routes', options)
    state = toggleMapSubChip(state, 'hike', options)
    state = toggleMapSubChip(state, 'hike', options)
    expect(mainChipFromState(state)).toBe('routes')
    expect(state.routeKinds).toEqual([])
  })

  it('routes chip filters flights off the map and strip', () => {
    const state = stateFromMainChip('routes', options)
    const shown = applyMapFilters(data, state)
    expect(shown.flights).toEqual([])
    expect(latestStripItems(data, shown).every((item) => item.kind !== 'flight')).toBe(true)
  })
})

describe('coverPhotoForFlight', () => {
  it('uses first linked pin with an asset', () => {
    expect(coverPhotoForFlight(data, 'f1')?.asset?._ref).toBe('img-cover')
  })
})

describe('stripPhotoPins', () => {
  it('keeps a flight cover photo when that flight is filtered off the strip', () => {
    const shown = {
      ...data,
      flights: [],
      pins: data.pins,
    }
    const pins = latestStripItems(data, shown)
      .filter((i) => i.kind === 'pin')
      .map((i) => i.id)
    expect(pins).toContain('p-cover')
  })
})

describe('latestStripItems', () => {
  it('includes flights with covers, tracks with photos, and unlinked photos only once', () => {
    const items = latestStripItems(data, data)
    const kinds = items.map((i) => `${i.kind}:${i.id}`)
    expect(kinds).toContain('flight:f1')
    expect(kinds).toContain('track:t1')
    expect(kinds).toContain('pin:p-loose')
    expect(kinds).not.toContain('pin:p-cover')
  })
})

describe('stripItemsForResults', () => {
  it('includes tracks and flights even without a cover photo', () => {
    const bare: MapData = {
      ...data,
      flights: [
        {
          _id: 'f-bare',
          title: 'No cover flight',
          path: {type: 'LineString', coordinates: '[[0,0],[1,1]]'},
          startedAt: '2025-02-01T00:00:00Z',
        },
      ],
      tracks: [
        {
          _id: 't-bare',
          title: 'No photo hike',
          activity: 'hike',
          route: {type: 'LineString', coordinates: '[[0,0],[1,1]]'},
          startedAt: '2025-02-02T00:00:00Z',
        },
      ],
      pins: [],
    }
    const rows = [
      {kind: 'track' as const, id: 't-bare', title: '', label: '', date: undefined, photo: undefined, miles: null},
      {kind: 'flight' as const, id: 'f-bare', title: '', label: '', date: undefined, photo: undefined, miles: null},
    ]
    const items = stripItemsForResults(bare, bare, rows)
    expect(items.map((i) => `${i.kind}:${i.id}`)).toEqual(['track:t-bare', 'flight:f-bare'])
  })
})