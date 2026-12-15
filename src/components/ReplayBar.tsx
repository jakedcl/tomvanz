'use client'

import type {ReplayController} from '@/lib/flyover/replay-controller'
import {ReplayControls} from './ReplayControls'

type Props = {
  replay: ReplayController
  onPlay: () => void
  className?: string
  style?: React.CSSProperties
}

/** Floating replay controls on the map (phones below the sheet, desktop top-right). */
export function ReplayBar({replay, onPlay, className = '', style}: Props) {
  return <ReplayControls replay={replay} onPlay={onPlay} variant="floating" className={className} style={style} />
}