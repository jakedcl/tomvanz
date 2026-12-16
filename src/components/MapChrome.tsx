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
  total: number
  onPick: (item: ResultItem) => void
  searchOpen: boolean
  onSearchOpenChange: (open: boolean) => void
  centered?: boolean
  threeD: boolean
  onChangeThreeD: (next: boolean) => void
  hideZoom?: boolean
  /** Hide the 3D stack while search results are open. */
  chromeReduced?: boolean
  onHeightChange: (px: number) => void
  /** Distance from the map container top to the bottom of this chrome (phone full sheet). */
  onChromeBottom?: (px: number) => void
  onZoomIn?: () => void
  onZoomOut?: () => void
  showDesktopZoom?: boolean
  onToggleAttribution?: () => void
  /** Y offset below the 3D / ⋯ stack (for map zoom placement on desktop). */
  onControlStackBottom?: (px: number) => void
}

/** Search and chips on the left; map controls stay fixed top-right regardless of filter wrap. */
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
  onToggleAttribution,
  onControlStackBottom,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const stackRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = contentRef.current
    const root = rootRef.current
    if (!el || !root) return
    const report = () => {
      onHeightChange(el.getBoundingClientRect().height)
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
  }, [onHeightChange, onChromeBottom, searchOpen, state.query, chromeReduced])

  useEffect(() => {
    if (!onControlStackBottom) return
    const stack = stackRef.current
    if (!stack) return
    const report = () => {
      // Stack is pinned to the top-right; height alone sets where MapLibre attribution sits.
      onControlStackBottom(Math.round(stack.getBoundingClientRect().height + 8))
    }
    report()
    const observer = new ResizeObserver(report)
    observer.observe(stack)
    return () => observer.disconnect()
  }, [onControlStackBottom, showDesktopZoom, hideZoom, chromeReduced])

  return (
    <div
      ref={rootRef}
      data-map-chrome
      className="pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40"
    >
      <div
        className={`pointer-events-none absolute right-4 top-0 md:right-6 transition-[opacity,visibility] duration-[200ms] motion-reduce:transition-none ${
          chromeReduced ? 'invisible opacity-0 [&_*]:pointer-events-none' : ''
        }`}
        aria-hidden={chromeReduced}
      >
        <div ref={stackRef} className="pointer-events-auto">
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
      <div
        ref={contentRef}
        className={`flex min-w-0 flex-col gap-2 px-4 pr-[68px] md:px-6 md:pr-[76px] ${centered ? 'md:pl-[416px]' : ''}`}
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
      </div>
    </div>
  )
}