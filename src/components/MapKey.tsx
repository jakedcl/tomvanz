'use client'

import {useState} from 'react'
import {droneColorForPilot} from '@/lib/flight-color'
import {trackColor} from '@/lib/track-color'

const PILOTS = [
  {name: 'Tom', color: droneColorForPilot('Tom')},
  {name: 'John', color: droneColorForPilot('John')},
  {name: 'Jake', color: droneColorForPilot('Jake')},
] as const

const ROUTES = [
  {name: 'Bike', color: trackColor('bike')},
  {name: 'Hike', color: trackColor('hike')},
  {name: 'Run', color: trackColor('run')},
  {name: 'Other', color: trackColor('other')},
] as const

function Swatch({color, label}: {color: string; label: string}) {
  return (
    <div className="flex min-h-9 items-center gap-2 md:min-h-11">
      <span
        className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/90 md:h-3.5 md:w-3.5"
        style={{backgroundColor: color}}
        aria-hidden
      />
      <span className="text-[12px] font-medium text-white/90 md:text-[13px]">{label}</span>
    </div>
  )
}

function KeyPanel({mobile, onClose}: {mobile?: boolean; onClose?: () => void}) {
  return (
    <aside
      aria-label="Map key"
      className={`tv-glass-1 tv-panel-in rounded-2xl p-4 ${
        mobile
          ? 'tv-key-panel-mobile absolute left-0 top-[calc(100%+6px)] z-20 overflow-y-auto overscroll-contain rounded-xl p-3'
          : 'max-w-[min(280px,calc(100vw-32px))]'
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-white/75">Key</p>
        {mobile && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-white/75 hover:bg-white/10"
            aria-label="Close key"
          >
            ×
          </button>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        <p className="col-span-2 mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-white/60">Pilots</p>
        {PILOTS.map((p) => (
          <Swatch key={p.name} color={p.color} label={p.name} />
        ))}
        <p className="col-span-2 mb-1 mt-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-white/60">Routes</p>
        {ROUTES.map((r) => (
          <Swatch key={r.name} color={r.color} label={r.name} />
        ))}
      </div>
    </aside>
  )
}

function MapKeyMobile() {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative shrink-0 self-start">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className={`tv-glass-1 flex h-10 min-w-10 items-center justify-center rounded-full px-3 text-[12px] font-semibold text-white ${
          open ? 'invisible' : ''
        }`}
      >
        Key
      </button>
      {open ? <KeyPanel mobile onClose={() => setOpen(false)} /> : null}
    </div>
  )
}

/** Desktop: always expanded (no client-only state). Mobile: collapsed “Key” button first. */
export function MapKey({mobile}: {mobile?: boolean}) {
  if (mobile) return <MapKeyMobile />
  return <KeyPanel />
}