import {describe, expect, it} from 'vitest'

import {
  DEFAULT_DRONE_REGISTRY,
  photoAircraftLabel,
  pilotAircraftLabel,
  resolveFlightPilot,
  resolvePhotoPilot,
} from './pilot'
import type {FlightDoc, PinDoc} from './sanity/types'

const registry = DEFAULT_DRONE_REGISTRY

const flight = (partial: Partial<FlightDoc> & Pick<FlightDoc, '_id'>): FlightDoc => ({
  title: 'Test',
  path: {type: 'LineString', coordinates: '[[0,0]]'},
  ...partial,
})

const pin = (partial: Partial<PinDoc> & Pick<PinDoc, '_id' | 'location'>): PinDoc => ({
  title: '',
  ...partial,
})

describe('resolveFlightPilot', () => {
  it('matches Tom and John Mini 3 flights by serial', () => {
    expect(
      resolveFlightPilot(
        flight({_id: 't', aircraft: 'DJI Mini 3', aircraftSerial: '687XN8R002051Q'}),
        registry,
      ),
    ).toBe('Tom')
    expect(
      resolveFlightPilot(
        flight({_id: 'j', aircraft: 'DJI Mini 3', aircraftSerial: '687XP3S002076E'}),
        registry,
      ),
    ).toBe('John')
  })

  it('falls back by model when serial is missing', () => {
    expect(resolveFlightPilot(flight({_id: 'a', aircraft: 'DJI Mini 3'}), registry)).toBe('Tom')
    expect(resolveFlightPilot(flight({_id: 'b', aircraft: 'DJI Mini SE'}), registry)).toBe('John')
    expect(resolveFlightPilot(flight({_id: 'c', aircraft: 'DJI Mavic Air'}), registry)).toBe('Jake')
  })

  it('leaves unassigned serials without a pilot', () => {
    expect(
      resolveFlightPilot(
        flight({_id: 'u', aircraft: 'DJI Air 2S', aircraftSerial: '3YT7L6Q003F05K'}),
        registry,
      ),
    ).toBeUndefined()
    expect(resolveFlightPilot(flight({_id: 'x', aircraft: 'DJI Air 2S'}), registry)).toBeUndefined()
  })
})

describe('resolvePhotoPilot', () => {
  const flights = [
    flight({
      _id: 'f-john',
      aircraft: 'DJI Mini 3',
      aircraftSerial: '687XP3S002076E',
    }),
  ]

  it('uses the linked flight pilot first', () => {
    expect(
      resolvePhotoPilot(
        pin({
          _id: 'p',
          isDrone: true,
          flightId: 'f-john',
          cameraModel: 'FC3682',
          location: {lat: 0, lng: 0},
        }),
        flights,
        registry,
      ),
    ).toBe('John')
  })

  it('falls back to camera FC codes', () => {
    expect(
      resolvePhotoPilot(
        pin({_id: 'p', isDrone: true, cameraModel: 'FC7203', location: {lat: 0, lng: 0}}),
        [],
        registry,
      ),
    ).toBe('John')
    expect(
      resolvePhotoPilot(
        pin({_id: 'p', isDrone: true, cameraModel: 'FC2103', location: {lat: 0, lng: 0}}),
        [],
        registry,
      ),
    ).toBe('Jake')
    expect(
      resolvePhotoPilot(
        pin({_id: 'p', isDrone: true, cameraModel: 'FC3682', location: {lat: 0, lng: 0}}),
        [],
        registry,
      ),
    ).toBe('Tom')
  })
})

describe('labels', () => {
  it('formats pilot and aircraft together', () => {
    expect(pilotAircraftLabel('Tom', 'DJI Mini 3')).toBe('Tom · DJI Mini 3')
    expect(pilotAircraftLabel(undefined, 'DJI Air 2S')).toBe('DJI Air 2S')
  })

  it('builds photo aircraft lines from flight or camera', () => {
    const flights = [flight({_id: 'f', aircraft: 'DJI Mini 3', aircraftSerial: '687XN8R002051Q'})]
    expect(
      photoAircraftLabel(
        pin({_id: 'p', isDrone: true, flightId: 'f', location: {lat: 0, lng: 0}}),
        flights,
        registry,
      ),
    ).toBe('Tom · DJI Mini 3')
  })
})