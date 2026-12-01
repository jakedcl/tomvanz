/** Camera height and tilt for each replay speed (3D follow). */
export const JOHN_VIEW_3D: Record<number, {zoom: number; pitch: number}> = {
  60: {zoom: 13.6, pitch: 74},
  150: {zoom: 11.4, pitch: 72},
  600: {zoom: 9.2, pitch: 68},
  1200: {zoom: 7.8, pitch: 64},
  4800: {zoom: 5.8, pitch: 60},
}

export const JOHN_DEFAULT_SPEED = 150

/** Follow camera for the John road-trip flyover, flat or tilted. */
export function johnFollowView(speed: number, threeD = true): {zoom: number; pitch: number} {
  const preset = JOHN_VIEW_3D[speed] ?? JOHN_VIEW_3D[JOHN_DEFAULT_SPEED]!
  if (threeD) return preset
  return {zoom: preset.zoom - 0.15, pitch: 0}
}