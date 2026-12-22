'use client'

import {useEffect, useRef, type CSSProperties, type ReactNode} from 'react'

export const COLLAPSED_W = 384
const PHOTO_W = 560
const EXPANDED_MAX_W = 960
const EXPANDED_VIEWPORT_MARGIN = 120

/** Floating glass detail panel on desktop (grows when a photo is expanded inline). */
export function MapDetailPanel({
  children,
  open,
  isPhoto = false,
  photoExpanded = false,
  onWidthChange,
}: {
  children: ReactNode
  open: boolean
  /** Photos get a wider panel, so the preview is bigger. */
  isPhoto?: boolean
  photoExpanded?: boolean
  /** Measured outer width (for map padding while expanded photos size to content). */
  onWidthChange?: (widthPx: number) => void
}) {
  const asideRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) {
      onWidthChange?.(0)
      return
    }
    const node = asideRef.current
    if (!node || !onWidthChange) return
    const report = () => onWidthChange(node.getBoundingClientRect().width)
    report()
    const observer = new ResizeObserver(report)
    observer.observe(node)
    return () => observer.disconnect()
  }, [open, onWidthChange, photoExpanded])

  if (!open) return null
  return (
    <aside
      ref={asideRef}
      aria-label="Details"
      data-photo-expanded={photoExpanded ? 'true' : 'false'}
      className={`tv-glass-2 tv-desktop-panel pointer-events-auto absolute left-6 z-30 flex h-auto max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-var(--tv-bar-height,56px)-32px)] flex-col overflow-hidden rounded-3xl transition-[width,max-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none top-[calc(8px+env(safe-area-inset-top)+var(--tv-bar-height,56px)+8px)] ${
        photoExpanded
          ? 'w-fit max-w-[min(960px,calc(100vw-120px))] min-w-0'
          : isPhoto
            ? 'w-[clamp(384px,44vw,560px)] max-w-[calc(100vw-48px)]'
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

export function desktopPanelWidthPx(viewportWidth: number, photoExpanded: boolean, isPhoto = false): number {
  if (!photoExpanded) {
    return isPhoto ? Math.min(PHOTO_W, Math.max(COLLAPSED_W, Math.round(viewportWidth * 0.44))) : COLLAPSED_W
  }
  return Math.min(EXPANDED_MAX_W, Math.max(COLLAPSED_W, viewportWidth - EXPANDED_VIEWPORT_MARGIN))
}

/** Map left inset: panel width plus left offset (24px) and a small gap (8px). */
export function desktopMapInsetLeft(
  viewportWidth: number,
  panelOpen: boolean,
  photoExpanded: boolean,
  isPhoto = false,
): number {
  if (!panelOpen) return 0
  return desktopPanelWidthPx(viewportWidth, photoExpanded, isPhoto) + 32
}