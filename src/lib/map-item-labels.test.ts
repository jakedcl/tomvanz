import {describe, expect, it} from 'vitest'

import {
  aerialInfoCardStats,
  flightInfoCardStats,
  formatSearchResultMeta,
  searchResultKindLabel,
  shortenAircraftModel,
  stripCardMetaLine,
} from './map-item-labels'
import {DEFAULT_DRONE_REGISTRY} from './pilot'
import type {FlightDoc, PinDoc} from './sanity/types'

describe('shortenAircraftModel', () => {
  it('drops the DJI prefix', () => {
    expect(shortenAircraftModel('DJI Mini 3')).toBe('Mini 3')
    expect(shortenAircraftModel('DJI Air 2S')).toBe('Air 2S')
  })
})

describe('searchResultKindLabel', () => {
  it('leads with item type and model, not pilot', () => {
    expect(
      searchResultKindLabel('flight', {aircraft: 'DJI Mini 3'}),
    ).toBe('Flight · Mini 3')
    expect(searchResultKindLabel('track', {activity: 'hike'})).toBe('Hike')
    expect(
      searchResultKindLabel('pin', {
        isDrone: true,
        pin: {_id: 'p', title: 'Shot', isDrone: true, cameraModel: 'FC3682', location: {lat: 0, lng: 0}},
        flights: [
          {_id: 'f', title: 'Fly', aircraft: 'DJI Mini 3', path: {type: 'LineString', coordinates: '[[0,0],[1,1]]'}},
        ],
      }),
    ).toBe('Aerial · Mini 3')
    expect(searchResultKindLabel('pin', {isDrone: false})).toBe('Photo')
  })
})

describe('formatSearchResultMeta', () => {
  it('joins type line, date, and distance', () => {
    expect(
      formatSearchResultMeta({
        label: 'Flight · Mini 3',
        date: 'Dec 13, 2026',
        miles: 1.2,
      }),
    ).toBe('Flight · Mini 3 · Dec 13, 2026 · 1.2 mi')
  })
})

describe('stripCardMetaLine', () => {
  const flight: FlightDoc = {
    _id: 'f1',
    title: 'Morning',
    aircraft: 'DJI Mini 3',
    startedAt: '2026-12-13T10:00:00Z',
    distanceMeters: 1609.344,
    durationSeconds: 600,
    path: {type: 'LineString', coordinates: '[[0,0],[1,1]]'},
  }

  it('shows model, distance, and duration without pilot', () => {
    expect(stripCardMetaLine({kind: 'flight', flight})).toBe('Mini 3 · 1.0 mi · 10m')
  })

  it('shows aircraft only for aerial photos', () => {
    const pin: PinDoc = {
      _id: 'p',
      title: 'Aerial',
      isDrone: true,
      flightId: 'f1',
      location: {lat: 0, lng: 0},
    }
    expect(stripCardMetaLine({kind: 'pin', pin}, {flights: [flight]})).toBe('Mini 3')
  })
})

describe('info card stats', () => {
  const registry = DEFAULT_DRONE_REGISTRY
  const flight: FlightDoc = {
    _id: 'f',
    title: 'Test',
    aircraft: 'DJI Mini 3',
    aircraftSerial: '687XN8R002051Q',
    startedAt: '2026-12-13T10:00:00Z',
    distanceMeters: 3218.688,
    durationSeconds: 900,
    maxHeightMeters: 100,
    place: 'Home',
    path: {type: 'LineString', coordinates: '[[0,0],[1,1]]'},
  }

  it('puts pilot credit after facts on flights', () => {
    const stats = flightInfoCardStats(flight, registry)
    expect(stats[stats.length - 1]).toBe('Tom')
    expect(stats).not.toContain('Tom · DJI Mini 3')
    expect(stats).toContain('Mini 3')
  })

  it('puts pilot after model on aerial photos', () => {
    const pin: PinDoc = {
      _id: 'p',
      title: 'Aerial',
      isDrone: true,
      flightId: 'f',
      at: '2026-12-13T11:00:00Z',
      location: {lat: 0, lng: 0},
    }
    const stats = aerialInfoCardStats(pin, [flight], registry)
    expect(stats[stats.length - 1]).toBe('Tom')
    expect(stats).toContain('Mini 3')
  })
})