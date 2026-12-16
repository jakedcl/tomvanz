/** True only while the user is dragging on the profile (pointer down on the chart until up/cancel). */
export function shouldSeekOnPointerMove(scrubbingActive: boolean): boolean {
  return scrubbingActive
}