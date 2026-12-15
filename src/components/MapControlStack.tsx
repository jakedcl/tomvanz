'use client'

type Props = {
  threeD: boolean
  onChangeThreeD: (next: boolean) => void
  /** When true, MapLibre zoom buttons are hidden via CSS (`data-hide-zoom`). */
  hideZoom?: boolean
}

export function MapControlStack({threeD, onChangeThreeD, hideZoom}: Props) {
  return (
    <div
      className="pointer-events-auto flex flex-col items-end gap-2"
      data-hide-zoom={hideZoom ? 'true' : undefined}
    >
      <button
        type="button"
        onClick={() => onChangeThreeD(!threeD)}
        aria-pressed={threeD}
        aria-label={threeD ? 'Switch to flat map' : 'Switch to 3D terrain'}
        className={`tv-press flex h-11 min-w-[3.5rem] items-center justify-center rounded-full px-4 text-[15px] font-semibold tv-glass-1 ${
          threeD ? 'bg-white text-[#111]' : 'text-white'
        }`}
      >
        3D
      </button>
    </div>
  )
}