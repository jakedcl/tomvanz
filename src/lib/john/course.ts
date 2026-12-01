import {bearingDegrees, sampleReplay, timeAtDistance, type ReplayTrack} from '@/lib/flyover/replay-track'

/**
 * The direction of travel at `meters` along the route, taken between the points `window` meters before and after
 * it. A short window follows each bend; a long one gives the general heading, so a camera that is far out
 * doesn't swing left and right with every wiggle of the road. Returns null if the two points coincide.
 */
export function courseOver(track: ReplayTrack, meters: number, window: number): number | null {
  const back = Math.max(0, meters - window)
  const ahead = Math.min(track.lengthMeters, meters + window)
  const a = sampleReplay(track, timeAtDistance(track, back))
  const b = sampleReplay(track, timeAtDistance(track, ahead))
  if (Math.abs(a.lng - b.lng) < 1e-7 && Math.abs(a.lat - b.lat) < 1e-7) return null
  return bearingDegrees(a.lng, a.lat, b.lng, b.lat)
}

/** How far each way to look for the camera's heading, by how many meters a pixel covers (about 300 px each way). */
export const cameraCourseWindow = (metersPerPixel: number) => Math.min(400_000, Math.max(150, metersPerPixel * 300))

/** The car's own heading looks a little way each way (a few car lengths on screen), so it still turns with the road. */
export const carCourseWindow = (metersPerPixel: number) => Math.min(30_000, Math.max(15, metersPerPixel * 60))
