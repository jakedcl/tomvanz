'use client'

import type {ReactNode} from 'react'

type Props = {
  threeD: boolean
  onChangeThreeD: (next: boolean) => void
  /** When true, MapLibre zoom buttons are hidden via CSS (`data-hide-zoom`). */
  hideZoom?: boolean
  /** Desktop: custom glass +/− that call these (MapLibre default zoom is off). */
  onZoomIn?: () => void
  onZoomOut?: () => void
  showDesktopZoom?: boolean
  onToggleAttribution?: () => void
}

function MapInfoIcon() {
  return (
    <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <path stroke="currentColor" strokeLinecap="round" strokeWidth="2" d="M12 11v5M12 8h.01" />
    </svg>
  )
}

function MapCtrlButton({
  children,
  onClick,
  ariaLabel,
  pressed,
}: {
  children: ReactNode
  onClick: () => void
  ariaLabel: string
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      className={`tv-map-ctrl-btn tv-press ${pressed ? 'tv-map-ctrl-btn-active' : ''}`}
    >
      {children}
    </button>
  )
}

export function MapControlStack({
  threeD,
  onChangeThreeD,
  hideZoom,
  onZoomIn,
  onZoomOut,
  showDesktopZoom,
  onToggleAttribution,
}: Props) {
  const zoomButtons =
    showDesktopZoom && onZoomIn && onZoomOut ? (
      <>
        <MapCtrlButton onClick={onZoomIn} ariaLabel="Zoom in">
          <span className="text-[22px] font-semibold leading-none">+</span>
        </MapCtrlButton>
        <MapCtrlButton onClick={onZoomOut} ariaLabel="Zoom out">
          <span className="text-[22px] font-semibold leading-none">−</span>
        </MapCtrlButton>
      </>
    ) : null

  return (
    <div
      className="pointer-events-auto flex flex-col items-end"
      data-hide-zoom={hideZoom ? 'true' : undefined}
    >
      <div className="tv-map-ctrl-stack tv-glass-1 flex w-11 flex-col overflow-hidden rounded-2xl">
        <MapCtrlButton
          onClick={() => onChangeThreeD(!threeD)}
          ariaLabel={threeD ? 'Switch to flat map' : 'Switch to 3D terrain'}
          pressed={threeD}
        >
          <span className="text-[13px] font-semibold tracking-tight">{threeD ? '3D' : '2D'}</span>
        </MapCtrlButton>
        {zoomButtons}
        {onToggleAttribution ? (
          <MapCtrlButton onClick={onToggleAttribution} ariaLabel="Map attribution">
            <MapInfoIcon />
          </MapCtrlButton>
        ) : null}
      </div>
    </div>
  )
}