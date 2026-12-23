'use client'

import {useEffect, useRef} from 'react'
import {MapFloatingBar} from './MapFloatingBar'
import {MapControlStack} from './MapControlStack'
import type {FilterOptions, MapFilterState, ResultItem} from '@/lib/map-filters'

type Props = {
  siteName: string
  state: MapFilterState
  onChange: (next: MapFilterState) => void
  filterGroups: FilterOptions
  results: ResultItem[]
  /** Nothing matched the whole search; the results are the nearest. */
  closest: boolean
  total: number
  onPick: (item: ResultItem) => void
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  threeD: boolean
  onChangeThreeD: (next: boolean) => void
  hideZoom?: boolean
  onHeightChange: (px: number) => void
  /** Distance from the map container top to the bottom of this chrome (phone full sheet). */
  onChromeBottom?: (px: number) => void
  /** Height of the search bar and its chips alone, without the map controls below them on the right. */
  onBarHeight?: (px: number) => void
  onZoomIn?: () => void
  onZoomOut?: () => void
  showDesktopZoom?: boolean
  onToggleAttribution?: () => void
}

/**
 * Search and filter chips, with the map controls at a fixed spot under the search bar on the right (on a phone, at the
 * end of the main chips' row). Every row of chips stays beside the controls and never pushes them down.
 */
export function MapChrome({
  siteName,
  state,
  onChange,
  filterGroups,
  results,
  closest,
  total,
  onPick,
  searchOpen,
  onSearchOpenChange,
  threeD,
  onChangeThreeD,
  hideZoom,
  onHeightChange,
  onChromeBottom,
  onBarHeight,
  onZoomIn,
  onZoomOut,
  showDesktopZoom,
  onToggleAttribution,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const controlsRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = contentRef.current
    const root = rootRef.current
    const controls = controlsRef.current
    if (!el || !root || !controls) return
    const report = () => {
      // The controls float beside the filters, so the chrome ends at whichever reaches lower.
      const box = el.getBoundingClientRect()
      const lowest = Math.max(box.bottom, controls.getBoundingClientRect().bottom)
      onHeightChange(lowest - box.top)
      onBarHeight?.(Math.round(el.firstElementChild?.getBoundingClientRect().height ?? 0))
      const container = root.parentElement
      if (onChromeBottom && container) {
        const bottom = lowest - container.getBoundingClientRect().top
        onChromeBottom(Math.round(bottom))
      }
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
    observer.observe(controls)
    return () => observer.disconnect()
  }, [onHeightChange, onChromeBottom, onBarHeight, searchOpen, state.query])

  return (
    <div
      ref={rootRef}
      data-map-chrome
      className="pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40"
    >
      <div
        ref={contentRef}
        className="pointer-events-none relative flex min-w-0 flex-col gap-2 px-4 md:px-6"
      >
        <MapFloatingBar
          siteName={siteName}
          state={state}
          onChange={onChange}
          filterGroups={filterGroups}
          results={results}
          closest={closest}
          total={total}
          onPick={onPick}
          searchOpen={searchOpen}
          onSearchOpenChange={onSearchOpenChange}
          embedded
        />
        <div ref={controlsRef} className="pointer-events-none absolute right-4 top-[64px] md:right-6 md:top-[74px]">
          <MapControlStack
            threeD={threeD}
            onChangeThreeD={onChangeThreeD}
            hideZoom={hideZoom}
            onZoomIn={onZoomIn}
            onZoomOut={onZoomOut}
            showDesktopZoom={showDesktopZoom}
            onToggleAttribution={onToggleAttribution}
          />
        </div>
      </div>
    </div>
  )
}