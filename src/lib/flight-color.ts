/** Tom / unassigned aerial accent (unchanged from the original single drone orange). */
export const FLIGHT_PATH_COLOR = '#d97706'

/** Per-pilot shades within the orange drone category (CIEDE2000 ≥ 20 between each pair). */
export const PILOT_DRONE_COLORS = {
  tom: '#d97706',
  /** Red-orange — clearly redder than Tom on the basemap. */
  john: '#d4300c',
  /** Bright gold — clearly yellower than Tom; dark flight-line halo keeps it readable. */
  jake: '#f5c518',
} as const

export const DEFAULT_DRONE_COLOR = FLIGHT_PATH_COLOR

/** Flights and photos with no resolved pilot (not Tom's default orange). */
export const UNASSIGNED_DRONE_COLOR = '#a8a29e'

export function droneColorForPilot(pilot: string | undefined): string {
  const key = pilot?.trim().toLowerCase()
  if (key === 'john') return PILOT_DRONE_COLORS.john
  if (key === 'jake') return PILOT_DRONE_COLORS.jake
  if (key === 'tom') return PILOT_DRONE_COLORS.tom
  return DEFAULT_DRONE_COLOR
}