'use client'

import type {CSSProperties, ReactNode} from 'react'

const COLLAPSED_W = 384
const EXPANDED_MAX_W = 960
const EXPANDED_VIEWPORT_MARGIN = 120

/** Floating glass detail panel on desktop (grows when a photo is expanded inline). */
export function MapDetailPanel({
  children,
  open,
  photoExpanded = false,
}: {
  children: ReactNode
  open: boolean
  photoExpanded?: boolean
}) {
  if (!open) return null
  return (
    <aside
      aria-label="Details"
      data-photo-expanded={photoExpanded ? 'true' : 'false'}
      className={`tv-glass-2 tv-desktop-panel pointer-events-auto absolute left-6 z-30 flex h-auto max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--tv-chrome-bottom,112px)-16px)] flex-col overflow-hidden rounded-3xl transition-[width,max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none top-[calc(8px+env(safe-area-inset-top)+var(--tv-chrome-bottom,112px)+8px)] ${
        photoExpanded
          ? 'w-[min(960px,calc(100vw-120px))] max-w-[calc(100vw-48px)]'
          : 'w-[384px] max-w-[calc(100vw-48px)]'
      }`}
      style={
        photoExpanded
          ? ({
              '--tv-desktop-panel-w': `min(${EXPANDED_MAX_W}px, calc(100vw - ${EXPANDED_VIEWPORT_MARGIN}px))`,
            } as CSSProperties)
          : undefined
      }
    >
      {children}
    </aside>
  )
}

export function desktopPanelWidthPx(viewportWidth: number, photoExpanded: boolean): number {
  if (!photoExpanded) return COLLAPSED_W
  return Math.min(EXPANDED_MAX_W, Math.max(COLLAPSED_W, viewportWidth - EXPANDED_VIEWPORT_MARGIN))
}

/** Map left inset: panel width plus left offset (24px) and a small gap (8px). */
export function desktopMapInsetLeft(viewportWidth: number, panelOpen: boolean, photoExpanded: boolean): number {
  if (!panelOpen) return 0
  return desktopPanelWidthPx(viewportWidth, photoExpanded) + 32
}