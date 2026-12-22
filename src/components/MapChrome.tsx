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

/** Search and filter chips full width; map controls sit below (not beside) the bar. */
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

  useEffect(() => {
    const el = contentRef.current
    const root = rootRef.current
    if (!el || !root) return
    const report = () => {
      onHeightChange(el.getBoundingClientRect().height)
      onBarHeight?.(Math.round(el.firstElementChild?.getBoundingClientRect().height ?? 0))
      const container = root.parentElement
      if (onChromeBottom && container) {
        const bottom = el.getBoundingClientRect().bottom - container.getBoundingClientRect().top
        onChromeBottom(Math.round(bottom))
      }
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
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
        className="pointer-events-none flex min-w-0 flex-col gap-2 px-4 md:px-6"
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
        <div className="pointer-events-none flex justify-end">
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