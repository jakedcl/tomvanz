'use client'

type Props = {
  threeD: boolean
  onChangeThreeD: (next: boolean) => void
  /** When true, MapLibre zoom buttons are hidden via CSS (`data-hide-zoom`). */
  hideZoom?: boolean
  /** Desktop: custom glass +/− that call these (MapLibre default zoom is off). */
  onZoomIn?: () => void
  onZoomOut?: () => void
  showDesktopZoom?: boolean
}

export function MapControlStack({
  threeD,
  onChangeThreeD,
  hideZoom,
  onZoomIn,
  onZoomOut,
  showDesktopZoom,
}: Props) {
  const zoomButtons =
    showDesktopZoom && onZoomIn && onZoomOut ? (
      <>
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          className="tv-press flex h-[44px] w-full items-center justify-center border-t border-white/10 text-[22px] font-semibold leading-none text-white"
        >
          +
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          className="tv-press flex h-[44px] w-full items-center justify-center border-t border-white/10 text-[22px] font-semibold leading-none text-white"
        >
          −
        </button>
      </>
    ) : null

  return (
    <div
      className="pointer-events-auto flex flex-col items-end gap-2"
      data-hide-zoom={hideZoom ? 'true' : undefined}
    >
      <div className="tv-glass-1 flex w-[44px] flex-col overflow-hidden rounded-2xl">
        <button
          type="button"
          onClick={() => onChangeThreeD(!threeD)}
          aria-pressed={threeD}
          aria-label={threeD ? 'Switch to flat map' : 'Switch to 3D terrain'}
          className={`tv-press flex h-[44px] w-full min-w-[44px] items-center justify-center text-[15px] font-semibold ${
            threeD ? 'bg-white text-[#111]' : 'text-white'
          }`}
        >
          3D
        </button>
        {zoomButtons}
      </div>
    </div>
  )
}