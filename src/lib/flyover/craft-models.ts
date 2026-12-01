/** Which replay craft to draw (routes split by GPS activity). */
export type CraftVisual = 'flight' | 'bike' | 'hike' | 'other'

export type CraftYawMode = 'nose-z' | 'nose-x'

export type CraftModelDef = {
  url: string | null
  /** Real-world size used for screen-space scale (meters). */
  referenceLengthM: number
  /** Target on-screen size: minimum px plus spread from zoom. */
  screenPxMin: number
  screenPxSpread: number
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
  screenPxMin: 48,
  screenPxSpread: 24,
  scaleFloor: 1.5,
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

const SIMPLE: CraftModelDef = {
  url: null,
  referenceLengthM: 0.5,
  screenPxMin: 14,
  screenPxSpread: 6,
  scaleFloor: 1,
  yawMode: 'nose-z',
}

/** Drop in `public/flyover/hike.glb` and set `url` here when a hike model is ready. */
export const CRAFT_MODELS: Record<CraftVisual, CraftModelDef> = {
  flight: DRONE,
  bike: BIKE,
  hike: SIMPLE,
  other: SIMPLE,
}

export function craftVisualForRouteActivity(activity: string | undefined): CraftVisual {
  if (activity === 'bike') return 'bike'
  if (activity === 'hike') return 'hike'
  return 'other'
}

/** Screen size in px, then convert to a scale multiplier on the mercator matrix (see car-layer). */
const CRAFT_PX_MAX = 96
export const SHADOW_PX = {min: 8, max: 36, target: 16}

export function craftScreenPx(mpp: number, def: CraftModelDef): number {
  const raw = def.screenPxMin + def.screenPxSpread * (mpp / 0.12) ** -0.25
  return Math.min(CRAFT_PX_MAX, Math.max(def.screenPxMin * 0.75, raw))
}

/** Model-only scale (mercator matrix stays at 1× so altitude and shadows stay in real meters). */
export function craftScaleMultiplier(mpp: number, def: CraftModelDef): number {
  const px = craftScreenPx(mpp, def)
  const scale = (px * mpp) / 0.4 / def.referenceLengthM
  const cap = (CRAFT_PX_MAX * mpp) / 0.4 / def.referenceLengthM
  return Math.max(def.scaleFloor, Math.min(cap, scale))
}

/** Shadow radius in local meters for a target on-screen size. */
export function shadowRadiusMeters(mpp: number, px = SHADOW_PX.target): number {
  const clamped = Math.min(SHADOW_PX.max, Math.max(SHADOW_PX.min, px))
  return clamped * mpp
}