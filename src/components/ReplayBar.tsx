'use client'

import type {ReplayController} from '@/lib/flyover/replay-controller'
import {ReplayControls} from './ReplayControls'

type Props = {
  replay: ReplayController
  onPlay: () => void | Promise<void>
  preparing?: boolean
  className?: string
  style?: React.CSSProperties
}

/** Floating replay controls on the map (phones below the sheet, desktop top-right). */
export function ReplayBar({replay, onPlay, preparing = false, className = '', style}: Props) {
  return (
    <ReplayControls
      replay={replay}
      onPlay={onPlay}
      preparing={preparing}
      variant="floating"
      className={className}
      style={style}
    />
  )
}