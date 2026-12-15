'use client'

import {useCallback, useLayoutEffect, useRef, useState, type CSSProperties} from 'react'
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

function KeyPanel({
  mobile,
  onClose,
  style,
}: {
  mobile?: boolean
  onClose?: () => void
  style?: CSSProperties
}) {
  return (
    <aside
      aria-label="Map key"
      style={style}
      className={`tv-glass-1 tv-panel-in rounded-2xl p-4 ${
        mobile
          ? 'tv-key-panel-mobile z-30 overflow-y-auto overscroll-contain rounded-xl p-3'
          : 'max-w-[min(280px,calc(100vw-32px))]'
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-white/75">Key</p>
        {mobile && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full text-white/75 hover:bg-white/10"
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

function chromeBottomPx(): number {
  const chrome = document.querySelector<HTMLElement>('[data-map-chrome]')
  return chrome ? chrome.getBoundingClientRect().bottom : 0
}

function obstacleTopPx(): number {
  const replay = document.querySelector('.tv-replay-bar')
  const strip = document.querySelector('.tv-strip')
  let top = window.innerHeight
  if (replay) top = Math.min(top, replay.getBoundingClientRect().top)
  if (strip) top = Math.min(top, strip.getBoundingClientRect().top)
  return top
}

function layoutMobileKeyPanel(anchor: DOMRect): CSSProperties {
  const vv = window.visualViewport
  const viewTop = vv?.offsetTop ?? 0
  const viewHeight = vv?.height ?? window.innerHeight
  const viewBottom = viewTop + viewHeight
  const chromeFloor = chromeBottomPx()
  const obstacleTop = obstacleTopPx()
  const width = Math.min(280, window.innerWidth - 32)
  const left = Math.max(16, Math.min(anchor.left, window.innerWidth - 32))

  const shortWide = window.matchMedia('(min-width: 768px) and (max-height: 500px)').matches
  const shortPhone = window.matchMedia('(max-width: 767px) and (max-height: 720px)').matches
  const panelWidth = shortPhone ? Math.min(200, window.innerWidth - 88) : width

  const minTop = Math.max(viewTop + 8, chromeFloor + 6)
  const maxBottom = Math.min(viewBottom - 8, obstacleTop - 8)
  const gap = 6

  const spaceBelow = maxBottom - (anchor.bottom + gap)
  const spaceAbove = anchor.top - gap - minTop
  const minScrollPanel = 96

  let top: number
  let maxHeight: number

  const placeBelow = () => {
    top = Math.max(anchor.bottom + gap, minTop)
    maxHeight = Math.max(minScrollPanel, maxBottom - top)
  }
  const placeAbove = () => {
    maxHeight = Math.max(minScrollPanel, Math.min(280, spaceAbove))
    top = Math.max(minTop, anchor.top - gap - maxHeight)
    maxHeight = Math.max(minScrollPanel, Math.min(maxHeight, maxBottom - top))
  }

  // Short-wide and replay/stack layouts: always grow downward under the chrome, never over the top bar.
  if (shortWide || spaceBelow >= spaceAbove) placeBelow()
  else placeAbove()

  return {
    position: 'fixed',
    left,
    top: top!,
    width: panelWidth,
    maxHeight: maxHeight!,
  }
}

function MapKeyMobile() {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef<HTMLButtonElement>(null)
  const [panelStyle, setPanelStyle] = useState<CSSProperties | undefined>()

  const measure = useCallback(() => {
    if (!open || !anchorRef.current) {
      setPanelStyle(undefined)
      return
    }
    setPanelStyle(layoutMobileKeyPanel(anchorRef.current.getBoundingClientRect()))
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    measure()
    const afterPaint = requestAnimationFrame(() => measure())
    const vv = window.visualViewport
    vv?.addEventListener('resize', measure)
    vv?.addEventListener('scroll', measure)
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(afterPaint)
      vv?.removeEventListener('resize', measure)
      vv?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [measure, open])

  return (
    <div className="relative shrink-0 self-start">
      <button
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className={`tv-glass-1 flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-[12px] font-semibold text-white ${
          open ? 'invisible' : ''
        }`}
      >
        Key
      </button>
      {open && panelStyle ? <KeyPanel mobile style={panelStyle} onClose={() => setOpen(false)} /> : null}
    </div>
  )
}

/** Desktop: always expanded (no client-only state). Mobile: collapsed “Key” button first. */
export function MapKey({mobile}: {mobile?: boolean}) {
  if (mobile) return <MapKeyMobile />
  return <KeyPanel />
}