import {TILT_PITCH} from '@/lib/map-three-d'
import type {CameraPose} from './camera-follow'

/** Camera pose after leaving a flyover: match the current 2D/3D toggle, not the tilt from follow. */
export function browsePoseAfterExit(pose: CameraPose, threeD: boolean, tiltPitch = TILT_PITCH): CameraPose {
  return {
    ...pose,
    pitch: threeD ? tiltPitch : 0,
    bearing: threeD ? pose.bearing : 0,
  }
}