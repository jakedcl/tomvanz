'use client'

import {useEffect, useRef} from 'react'
import {MapFloatingBar} from './MapFloatingBar'
import {MapKey} from './MapKey'
import {MapControlStack} from './MapControlStack'
import type {FilterOptions, MapFilterState, ResultItem} from '@/lib/map-filters'

type Props = {
  siteName: string
  state: MapFilterState
  onChange: (next: MapFilterState) => void
  filterGroups: FilterOptions
  results: ResultItem[]
  total: number
  onPick: (item: ResultItem) => void
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  centered?: boolean
  threeD: boolean
  onChangeThreeD: (next: boolean) => void
  hideZoom?: boolean
  /** Hide Key and 3D stack while search results are open. */
  chromeReduced?: boolean
  onHeightChange: (px: number) => void
  /** Distance from the map container top to the bottom of this chrome (phone full sheet). */
  onChromeBottom?: (px: number) => void
  onZoomIn?: () => void
  onZoomOut?: () => void
  showDesktopZoom?: boolean
  /** Y offset below the 3D / ⋯ stack (for map zoom placement on desktop). */
  onControlStackBottom?: (px: number) => void
}

/** Search, chips, results, then Key and map controls — stacked without overlap. */
export function MapChrome({
  siteName,
  state,
  onChange,
  filterGroups,
  results,
  total,
  onPick,
  searchOpen,
  onSearchOpenChange,
  centered,
  threeD,
  onChangeThreeD,
  hideZoom,
  chromeReduced,
  onHeightChange,
  onChromeBottom,
  onZoomIn,
  onZoomOut,
  showDesktopZoom,
  onControlStackBottom,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const stackRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const report = () => {
      onHeightChange(el.getBoundingClientRect().height)
      const container = el.parentElement
      if (onChromeBottom && container) {
        const bottom = el.getBoundingClientRect().bottom - container.getBoundingClientRect().top
        onChromeBottom(Math.round(bottom))
      }
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
    return () => observer.disconnect()
  }, [onHeightChange, onChromeBottom, searchOpen, state.query, chromeReduced])

  useEffect(() => {
    if (!onControlStackBottom) return
    const root = rootRef.current
    const stack = stackRef.current
    if (!root || !stack) return
    const report = () => {
      const rootTop = root.getBoundingClientRect().top
      const stackBottom = stack.getBoundingClientRect().bottom
      onControlStackBottom(Math.round(stackBottom - rootTop + 8))
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(root)
    observer.observe(stack)
    return () => observer.disconnect()
  }, [onControlStackBottom, searchOpen, state.query, chromeReduced, centered])

  return (
    <div
      ref={rootRef}
      data-map-chrome
      className="pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40 flex flex-col gap-2 px-4 md:px-6"
    >
      <MapFloatingBar
        siteName={siteName}
        state={state}
        onChange={onChange}
        filterGroups={filterGroups}
        results={results}
        total={total}
        onPick={onPick}
        searchOpen={searchOpen}
        onSearchOpenChange={onSearchOpenChange}
        centered={centered}
        embedded
      />
      <div
        className={`pointer-events-none flex items-start justify-between gap-3 transition-[opacity,visibility] duration-[200ms] motion-reduce:transition-none ${
          chromeReduced ? 'invisible opacity-0 [&_*]:pointer-events-none' : ''
        }`}
        aria-hidden={chromeReduced}
      >
        {centered ? null : (
          <>
            <div className="tv-key-compact pointer-events-auto md:hidden">
              <MapKey mobile />
            </div>
            <div className="tv-key-desktop pointer-events-auto hidden md:block">
              <MapKey />
            </div>
          </>
        )}
        <div className="flex-1" />
        <div ref={stackRef} className="pointer-events-auto">
          <MapControlStack
            threeD={threeD}
            onChangeThreeD={onChangeThreeD}
            hideZoom={hideZoom}
            onZoomIn={onZoomIn}
            onZoomOut={onZoomOut}
            showDesktopZoom={showDesktopZoom}
          />
        </div>
      </div>
    </div>
  )
}
