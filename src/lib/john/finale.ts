import type {JohnStop} from './stops'

/** Stops whose chart distance the car has reached (inclusive), stable when scrubbing. */
export function visibleStopsAtDistance(stops: JohnStop[], distanceMeters: number, epsilon = 0.5): JohnStop[] {
  return stops.filter((s) => distanceMeters + epsilon >= s.distanceMeters)
}

/** Whether playback has reached the trip end and the finale should run (once). */
export function shouldEnterFinale(t: number, durationSeconds: number, alreadyInFinale: boolean): boolean {
  if (alreadyInFinale) return false
  if (durationSeconds <= 0) return false
  return t >= durationSeconds - 1e-6
}

/** How many finale pins should be visible after `elapsedMs` of staggered reveal. */
export function finalePinsRevealed(stopCount: number, elapsedMs: number, intervalMs = 320): number {
  if (stopCount <= 0) return 0
  if (elapsedMs < 0) return 0
  return Math.min(stopCount, Math.floor(elapsedMs / intervalMs) + 1)
}

export const CAR_FINALE_FADE_MS = 500

/** Re-center is hidden during the end-of-drive finale; it returns once playback resumes after Replay. */
export function shouldShowRecenterButton(opts: {following: boolean; inFinale: boolean; playing: boolean}): boolean {
  if (opts.following) return false
  if (opts.inFinale && !opts.playing) return false
  return true
}