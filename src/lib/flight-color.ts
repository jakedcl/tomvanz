/** Tom / unassigned aerial accent (unchanged from the original single drone orange). */
export const FLIGHT_PATH_COLOR = '#d97706'

/** Per-pilot shades within the orange drone category (distinct on typical map basemaps). */
export const PILOT_DRONE_COLORS = {
  tom: '#d97706',
  /** Fiery red-orange — redder than Tom, still reads as orange on the map. */
  john: '#e04a0c',
  /** Golden amber — clearly yellower than Tom's base orange. */
  jake: '#f0a202',
} as const

export const DEFAULT_DRONE_COLOR = FLIGHT_PATH_COLOR

export function droneColorForPilot(pilot: string | undefined): string {
  const key = pilot?.trim().toLowerCase()
  if (key === 'john') return PILOT_DRONE_COLORS.john
  if (key === 'jake') return PILOT_DRONE_COLORS.jake
  if (key === 'tom') return PILOT_DRONE_COLORS.tom
  return DEFAULT_DRONE_COLOR
}