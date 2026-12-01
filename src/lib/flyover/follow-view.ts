import type {ReplaySpeed} from '@/lib/flyover/replay-track'
import {FOLLOW_PITCH, FOLLOW_ZOOM} from '@/lib/flyover/camera-follow'

/** Follow zoom and pitch: flights stay close; fast route replay pulls up and flattens. */
export function followView(
  kind: 'flight' | 'route',
  speed: ReplaySpeed,
): {zoom: number; pitch: number} {
  if (kind === 'flight') {
    return {zoom: FOLLOW_ZOOM.flight, pitch: FOLLOW_PITCH}
  }
  const base = {zoom: FOLLOW_ZOOM.route, pitch: FOLLOW_PITCH}
  if (speed === 1) return base
  if (speed === 32 || speed === 100) return {zoom: 16.4, pitch: 56}
  return {zoom: 15.2, pitch: 50}
}