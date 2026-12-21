'use client'

type ViewMode = 'list' | 'map'

type Props = {
  mode: ViewMode
  onChange: (mode: ViewMode) => void
}

function ListIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 7h14M5 12h14M5 17h14"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MapIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 4 4 6v14l5-2 6 2 5-2V4l-5 2-6-2Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M9 4v14M15 6v14" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

export function ViewModeToggle({mode, onChange}: Props) {
  return (
    <div className="jp-view-toggle" role="group" aria-label="List or map view">
      <button
        type="button"
        className={mode === 'list' ? 'jp-view-btn jp-view-btn-active' : 'jp-view-btn'}
        aria-pressed={mode === 'list'}
        aria-label="List view"
        onClick={() => onChange('list')}
      >
        <ListIcon />
      </button>
      <button
        type="button"
        className={mode === 'map' ? 'jp-view-btn jp-view-btn-active' : 'jp-view-btn'}
        aria-pressed={mode === 'map'}
        aria-label="Map view"
        onClick={() => onChange('map')}
      >
        <MapIcon />
      </button>
    </div>
  )
}