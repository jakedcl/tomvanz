import {bearingDegrees, sampleReplay, timeAtDistance, type ReplayTrack} from '@/lib/flyover/replay-track'

/**
 * The direction of travel at `meters` along the path, taken between points `window` meters before and after.
 * A short window follows each bend; a long one smooths wiggles for the follow camera.
 */
export function courseOver(track: ReplayTrack, meters: number, window: number): number | null {
  const back = Math.max(0, meters - window)
  const ahead = Math.min(track.lengthMeters, meters + window)
  const a = sampleReplay(track, timeAtDistance(track, back))
  const b = sampleReplay(track, timeAtDistance(track, ahead))
  if (Math.abs(a.lng - b.lng) < 1e-7 && Math.abs(a.lat - b.lat) < 1e-7) return null
  return bearingDegrees(a.lng, a.lat, b.lng, b.lat)
}

/** How far each way to look for the camera heading (~300 px of ground). */
export function cameraCourseWindow(metersPerPixel: number): number {
  return Math.min(400_000, Math.max(150, metersPerPixel * 300))
}

/** The craft heading uses a shorter window (~60 px) so it still turns with the path. */
export function craftCourseWindow(metersPerPixel: number): number {
  return Math.min(30_000, Math.max(15, metersPerPixel * 60))
}