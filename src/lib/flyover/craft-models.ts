/** Which replay craft to draw (routes split by GPS activity). */
export type CraftVisual = 'flight' | 'bike' | 'hike' | 'other'

export type CraftYawMode = 'nose-z' | 'nose-x' | 'flat-y'

export type CraftModelDef = {
  url: string | null
  /**
   * Model extent that reads on screen after the craft renderer's X rotation (meters):
   * bike wheelbase, hiker standing height, drone diagonal span.
   */
  referenceLengthM: number
  /** Target on-screen size: minimum px plus spread from zoom. */
  screenPxMin: number
  screenPxSpread: number
  /** Override {@link CRAFT_PX_MAX} for this craft (target is pre-/0.4 in {@link craftApparentScreenPx}). */
  screenPxMax?: number
  /** Never shrink below this three.js scale multiplier. */
  scaleFloor: number
  yawMode: CraftYawMode
  wheelRadiusM?: number
  /** Tip nose with road slope (bike). */
  slopePitch?: boolean
}

const DRONE: CraftModelDef = {
  url: '/flyover/mini3.glb',
  referenceLengthM: 0.356,
  screenPxMin: 38,
  screenPxSpread: 18,
  screenPxMax: 68,
  scaleFloor: 1.05,
  yawMode: 'nose-z',
}

const BIKE: CraftModelDef = {
  url: '/flyover/bike.glb',
  referenceLengthM: 1.71,
  screenPxMin: 64,
  screenPxSpread: 24,
  scaleFloor: 1.2,
  yawMode: 'nose-x',
  wheelRadiusM: 0.34,
  slopePitch: true,
}

const HIKE: CraftModelDef = {
  url: '/flyover/hike.glb',
  referenceLengthM: 1.72,
  screenPxMin: 28,
  screenPxSpread: 8,
  screenPxMax: 44,
  scaleFloor: 1,
  yawMode: 'nose-x',
}

const SIMPLE: CraftModelDef = {
  url: null,
  referenceLengthM: 0.52,
  screenPxMin: 36,
  screenPxSpread: 8,
  scaleFloor: 1,
  /** Arrow tip along −Y in holder space (mercator Y flip makes that north at bearing 0). */
  yawMode: 'flat-y',
}

export const CRAFT_MODELS: Record<CraftVisual, CraftModelDef> = {
  flight: DRONE,
  bike: BIKE,
  hike: HIKE,
  other: SIMPLE,
}

export function craftVisualForRouteActivity(activity: string | undefined): CraftVisual {
  if (activity === 'bike') return 'bike'
  if (activity === 'hike' || activity === 'run') return 'hike'
  return 'other'
}

/** Screen size in px, then convert to a scale multiplier on the mercator matrix (see car-layer). */
const CRAFT_PX_MAX = 96
export const SHADOW_PX = {min: 8, max: 36, target: 16}

export function craftScreenPx(mpp: number, def: CraftModelDef): number {
  const raw = def.screenPxMin + def.screenPxSpread * (mpp / 0.12) ** -0.25
  const pxMax = def.screenPxMax ?? CRAFT_PX_MAX
  return Math.min(pxMax, Math.max(def.screenPxMin * 0.75, raw))
}

/** Model-only scale (mercator matrix stays at 1× so altitude and shadows stay in real meters). */
export function craftScaleMultiplier(mpp: number, def: CraftModelDef): number {
  const px = craftScreenPx(mpp, def)
  const pxMax = def.screenPxMax ?? CRAFT_PX_MAX
  const scale = (px * mpp) / 0.4 / def.referenceLengthM
  const cap = (pxMax * mpp) / 0.4 / def.referenceLengthM
  return Math.max(def.scaleFloor, Math.min(cap, scale))
}

/** On-screen size in px when {@link referenceLengthM} matches the model's visible extent. */
export function craftApparentScreenPx(mpp: number, def: CraftModelDef): number {
  return (def.referenceLengthM * craftScaleMultiplier(mpp, def)) / mpp
}

/** Shadow radius in local meters for a target on-screen size. */
export function shadowRadiusMeters(mpp: number, px = SHADOW_PX.target): number {
  const clamped = Math.min(SHADOW_PX.max, Math.max(SHADOW_PX.min, px))
  return clamped * mpp
}

/**
 * Holder rotation about Z (layer space: X east, Y north). GLB models use nose-z / nose-x
 * after rotation.x; flat markers draw the tip along −Y (mercator scale flips Y).
 */
export function craftHolderYawRad(bearingDeg: number, mode: CraftYawMode): number {
  const b = (bearingDeg * Math.PI) / 180
  if (mode === 'flat-y') return Math.PI - b
  if (mode === 'nose-x') return Math.PI / 2 - b
  return Math.PI - b
}

/** Unit direction of the tip (−Y in holder space) in layer XY before mercator Y flip. */
export function flatTipDirection(bearingDeg: number): {x: number; y: number} {
  const yaw = craftHolderYawRad(bearingDeg, 'flat-y')
  const x = Math.sin(yaw)
  const y = -Math.cos(yaw)
  return {x, y}
}

/** DOM fallback: tip drawn pointing up; CSS rotate is clockwise from north. */
export function domMarkerHeadingDeg(course: number): number {
  return ((course % 360) + 360) % 360
}

/**
 * Rotor arm groups in `public/flyover/mini3.glb` (each is a pivot at the motor; not merged).
 * Children include `Propeller_0`, `Safety_orange_1`, fasteners, etc.
 */
export const MINI3_ROTOR_NODE_NAMES = [
  'Front_right_rotor',
  'Rear_right_rotor',
  'Front_left_rotor',
  'Rear_left_rotor',
] as const

export const FLIGHT_ROTOR_RAD_PER_SEC = 28

/** Spin direction for diagonal motor pairs (index matches {@link MINI3_ROTOR_NODE_NAMES}). */
export function flightRotorSpinSign(rotorIndex: number): number {
  return rotorIndex === 0 || rotorIndex === 3 ? 1 : -1
}

/** Frame-rate–independent prop angle advance (craft renderer clamps dt). */
export function advanceFlightRotorAngle(angleRad: number, dtSec: number, radPerSec = FLIGHT_ROTOR_RAD_PER_SEC): number {
  const dt = Math.min(0.05, Math.max(0, dtSec))
  return angleRad + dt * radPerSec
}