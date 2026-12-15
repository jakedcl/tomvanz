import {aircraftFromCameraModel} from './dji-camera'
import {droneColorForPilot, UNASSIGNED_DRONE_COLOR} from './flight-color'
import type {FlightDoc, PinDoc} from './sanity/types'

export type DroneRegistryEntry = {
  pilot: string
  model: string
  serial?: string
}

/** Studio defaults until site settings are edited in Sanity. */
export const DEFAULT_DRONE_REGISTRY: DroneRegistryEntry[] = [
  {pilot: 'Tom', model: 'DJI Mini 3', serial: '687XN8R002051Q'},
  {pilot: 'John', model: 'DJI Mini 3', serial: '687XP3S002076E'},
  {pilot: 'John', model: 'DJI Mini SE', serial: '4AECJ9H0020ZJJ'},
  {pilot: 'Jake', model: 'DJI Mavic Air'},
]

const MODEL_FALLBACK_PILOT: Record<string, string> = {
  'dji mini 3': 'Tom',
  'dji mini se': 'John',
  'dji mavic air': 'Jake',
}

/** FC codes when a photo has no linked flight (or the flight has no pilot). */
const CAMERA_PILOT: Record<string, string> = {
  FC3682: 'Tom',
  FC7203: 'John',
  FC2103: 'Jake',
}

export function normalizeDroneSerial(serial: string): string {
  return serial.trim().toUpperCase()
}

export function normalizeDroneModel(model: string): string {
  return model.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function pilotKey(name: string): string {
  return name.trim().toLowerCase()
}

export function droneRegistry(studio?: DroneRegistryEntry[] | null): DroneRegistryEntry[] {
  return studio?.length ? studio : DEFAULT_DRONE_REGISTRY
}

export function resolveFlightPilot(
  flight: Pick<FlightDoc, 'aircraft' | 'aircraftSerial'>,
  registry: DroneRegistryEntry[],
): string | undefined {
  const serial = flight.aircraftSerial?.trim()
  if (serial) {
    const want = normalizeDroneSerial(serial)
    const bySerial = registry.find(
      (entry) => entry.serial && normalizeDroneSerial(entry.serial) === want,
    )
    if (bySerial) return bySerial.pilot
  }
  const model = flight.aircraft?.trim()
  if (model) {
    return MODEL_FALLBACK_PILOT[normalizeDroneModel(model)]
  }
  return undefined
}

export function resolvePhotoPilot(
  pin: Pick<PinDoc, 'isDrone' | 'flightId' | 'cameraModel'>,
  flights: FlightDoc[],
  registry: DroneRegistryEntry[],
): string | undefined {
  if (!pin.isDrone) return undefined
  if (pin.flightId) {
    const flight = flights.find((item) => item._id === pin.flightId)
    if (flight) {
      const fromFlight = resolveFlightPilot(flight, registry)
      if (fromFlight) return fromFlight
    }
  }
  const code = pin.cameraModel?.trim().toUpperCase()
  if (code && CAMERA_PILOT[code]) return CAMERA_PILOT[code]
  const aircraft = aircraftFromCameraModel(pin.cameraModel)
  if (aircraft) return MODEL_FALLBACK_PILOT[normalizeDroneModel(aircraft)]
  return undefined
}

/** e.g. `Tom · DJI Mini 3` or just the model when the pilot is unknown. */
export function pilotAircraftLabel(pilot: string | undefined, aircraft: string | undefined): string | undefined {
  const model = aircraft?.trim()
  if (!model) return pilot?.trim() || undefined
  if (pilot?.trim()) return `${pilot.trim()} · ${model}`
  return model
}

export function photoAircraftLabel(
  pin: Pick<PinDoc, 'isDrone' | 'flightId' | 'cameraModel'>,
  flights: FlightDoc[],
  registry: DroneRegistryEntry[],
): string | undefined {
  if (!pin.isDrone) return undefined
  const flight = pin.flightId ? flights.find((item) => item._id === pin.flightId) : undefined
  const aircraft = flight?.aircraft?.trim() || aircraftFromCameraModel(pin.cameraModel)
  return pilotAircraftLabel(resolvePhotoPilot(pin, flights, registry), aircraft)
}

export function flightDroneColor(
  flight: Pick<FlightDoc, 'aircraft' | 'aircraftSerial'>,
  registry: DroneRegistryEntry[],
): string {
  const pilot = resolveFlightPilot(flight, registry)
  return pilot ? droneColorForPilot(pilot) : UNASSIGNED_DRONE_COLOR
}

export function pinDroneColor(
  pin: Pick<PinDoc, 'isDrone' | 'flightId' | 'cameraModel'>,
  flights: FlightDoc[],
  registry: DroneRegistryEntry[],
): string {
  const pilot = resolvePhotoPilot(pin, flights, registry)
  return pilot ? droneColorForPilot(pilot) : UNASSIGNED_DRONE_COLOR
}