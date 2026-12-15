import {describe, expect, it} from 'vitest'

import {ciede2000} from './ciede2000'
import {droneColorForPilot, FLIGHT_PATH_COLOR, PILOT_DRONE_COLORS, UNASSIGNED_DRONE_COLOR} from './flight-color'
import {DEFAULT_DRONE_REGISTRY, flightDroneColor, pinDroneColor, resolveFlightPilot} from './pilot'
import type {FlightDoc, PinDoc} from './sanity/types'

describe('droneColorForPilot', () => {
  it('keeps pilot shades at least ΔE00 20 apart', () => {
    const {tom, john, jake} = PILOT_DRONE_COLORS
    expect(ciede2000(tom, john)).toBeGreaterThanOrEqual(20)
    expect(ciede2000(tom, jake)).toBeGreaterThanOrEqual(20)
    expect(ciede2000(john, jake)).toBeGreaterThanOrEqual(20)
  })

  it('maps known pilots to distinct shades', () => {
    expect(droneColorForPilot('Tom')).toBe(PILOT_DRONE_COLORS.tom)
    expect(droneColorForPilot('John')).toBe(PILOT_DRONE_COLORS.john)
    expect(droneColorForPilot('Jake')).toBe(PILOT_DRONE_COLORS.jake)
  })

  it('uses Tom’s orange for unknown or missing pilots', () => {
    expect(droneColorForPilot(undefined)).toBe(FLIGHT_PATH_COLOR)
    expect(droneColorForPilot('')).toBe(FLIGHT_PATH_COLOR)
  })

  it('matches flight and pin resolution to the same shade', () => {
    const registry = DEFAULT_DRONE_REGISTRY
    const johnFlight: FlightDoc = {
      _id: 'f',
      title: 'x',
      aircraft: 'DJI Mini 3',
      aircraftSerial: '687XP3S002076E',
      path: {type: 'LineString', coordinates: '[[0,0]]'},
    }
    expect(flightDroneColor(johnFlight, registry)).toBe(PILOT_DRONE_COLORS.john)
    expect(resolveFlightPilot(johnFlight, registry)).toBe('John')

    const jakePin: PinDoc = {
      _id: 'p',
      title: '',
      isDrone: true,
      cameraModel: 'FC2103',
      location: {lat: 0, lng: 0},
    }
    expect(pinDroneColor(jakePin, [], registry)).toBe(PILOT_DRONE_COLORS.jake)
  })

  it('draws photos with no resolved pilot in neutral gray', () => {
    const orphan: PinDoc = {
      _id: 'o',
      title: '',
      isDrone: true,
      cameraModel: 'FC9999',
      location: {lat: 0, lng: 0},
    }
    expect(pinDroneColor(orphan, [], DEFAULT_DRONE_REGISTRY)).toBe(UNASSIGNED_DRONE_COLOR)
  })

  it('draws unassigned flights in neutral gray', () => {
    const unassigned: FlightDoc = {
      _id: 'u',
      title: 'x',
      aircraft: 'DJI Air 2S',
      aircraftSerial: '3YT7L6Q003F05K',
      path: {type: 'LineString', coordinates: '[[0,0]]'},
    }
    expect(flightDroneColor(unassigned, DEFAULT_DRONE_REGISTRY)).toBe(UNASSIGNED_DRONE_COLOR)
  })
})