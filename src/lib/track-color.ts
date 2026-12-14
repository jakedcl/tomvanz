export type TrackActivity = 'bike' | 'hike' | 'run' | 'other'

/** Hike and run lines use a dashed style on the map. */
export function footRouteDashed(activity: TrackActivity): boolean {
  return activity === 'hike' || activity === 'run'
}

/** Line color from the track's activity field in Studio. */
export function trackColor(activity: TrackActivity): string {
  if (activity === 'hike') return '#2d6a4f'
  if (activity === 'run') return '#8e44ad'
  if (activity === 'bike') return '#1874a5'
  return '#9c6644'
}

/**
 * The bright "already covered" colour of a route during a replay: neon green for a hike, neon purple for a run,
 * neon blue for a bike ride (the same families as their lines), a neon amber for anything else. Flights glow neon orange.
 */
export function neonTrailColor(activity: TrackActivity): string {
  if (activity === 'hike') return '#3dff74'
  if (activity === 'run') return '#d46bff'
  if (activity === 'bike') return '#2fa8ff'
  return '#ffb02e'
}
