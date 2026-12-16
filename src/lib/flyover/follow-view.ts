import type {ReplaySpeed} from '@/lib/flyover/replay-track'
import {FOLLOW_PITCH, FOLLOW_ZOOM} from '@/lib/flyover/camera-follow'

/** Follow zoom and pitch: flights stay close; fast route replay pulls up and flattens. */
export function followView(
  kind: 'flight' | 'route',
  speed: ReplaySpeed,
  threeD = true,
): {zoom: number; pitch: number} {
  if (!threeD) {
    if (kind === 'flight') {
      return {zoom: FOLLOW_ZOOM.flight - 0.4, pitch: 0}
    }
    const base = {zoom: FOLLOW_ZOOM.route - 0.2, pitch: 0}
    if (speed === 1) return base
    if (speed === 32) return {zoom: 15.0, pitch: 0}
    return {zoom: 14.2, pitch: 0}
  }
  if (kind === 'flight') {
    // Keep chase distance steady at every replay speed (no pull-back at 32×/64×).
    return {zoom: FOLLOW_ZOOM.flight, pitch: FOLLOW_PITCH}
  }
  const base = {zoom: FOLLOW_ZOOM.route, pitch: FOLLOW_PITCH}
  if (speed === 1) return base
  if (speed === 32 || speed === 100) return {zoom: 15.2, pitch: 52}
  return {zoom: 14.4, pitch: 46}
}