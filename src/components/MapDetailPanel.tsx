'use client'

import type {ReactNode} from 'react'

/** Floating glass detail panel on desktop (400px wide, 24px inset). */
export function MapDetailPanel({children, open}: {children: ReactNode; open: boolean}) {
  if (!open) return null
  return (
    <aside
      aria-label="Details"
      className="tv-glass-2 tv-desktop-panel pointer-events-auto absolute left-6 top-24 z-30 flex w-[400px] max-w-[calc(100vw-48px)] max-h-[min(calc(100vh-48px-env(safe-area-inset-top)),900px)] flex-col overflow-hidden rounded-3xl"
    >
      {children}
    </aside>
  )
}