import {describe, expect, it} from 'vitest'
import {resultList} from './map-filters'
import {
  lineIntersectsViewport,
  pointInViewport,
  resultItemInViewport,
  viewportStripItems,
} from './map-viewport-strip'
import type {MapData} from './sanity/types'

const view = {west: -1, east: 1, south: -1, north: 1}

const data: MapData = {
  name: 'test',
  flights: [],
  pins: [
    {
      _id: 'in',
      title: 'In',
      location: {lat: 0.5, lng: 0.5},
      photo: {asset: {_ref: 'a'}},
    },
    {
      _id: 'out',
      title: 'Out',
      location: {lat: 5, lng: 5},
      photo: {asset: {_ref: 'b'}},
    },
  ],
  tracks: [
    {
      _id: 't-cross',
      title: 'Cross',
      activity: 'hike',
      route: {type: 'LineString', coordinates: '[[-2,0],[2,0]]'},
      photo: {asset: {_ref: 't'}},
    },
  ],
  drones: [],
}

describe('pointInViewport', () => {
  it('includes points inside the box', () => {
    expect(pointInViewport(0, 0, view)).toBe(true)
    expect(pointInViewport(2, 0, view)).toBe(false)
  })
})

describe('lineIntersectsViewport', () => {
  it('includes lines that cross the view without a vertex inside', () => {
    expect(lineIntersectsViewport([[-2, 0], [2, 0]], view)).toBe(true)
    expect(lineIntersectsViewport([[3, 0], [4, 0]], view)).toBe(false)
  })
})

describe('viewportStripItems', () => {
  it('keeps resultList order and only in-view rows', () => {
    const results = resultList(data, () => null)
    const items = viewportStripItems(data, data, view, results)
    expect(items.map((i) => i.id)).toEqual(['t-cross', 'in'])
    expect(resultItemInViewport(data, results.find((r) => r.id === 'out')!, view)).toBe(false)
  })
})