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
  mobileKey?: boolean
  hidden?: boolean
  onHeightChange: (px: number) => void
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
  mobileKey,
  hidden,
  onHeightChange,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const report = () => onHeightChange(el.getBoundingClientRect().height)
    report()
    const observer = new ResizeObserver(report)
    observer.observe(el)
    return () => observer.disconnect()
  }, [onHeightChange, searchOpen, state.query, hidden])

  return (
    <div
      ref={rootRef}
      className={`pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40 flex flex-col gap-2 px-4 transition-[opacity,transform,visibility] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] md:px-6 motion-reduce:transition-none ${
        hidden ? 'invisible -translate-y-3 opacity-0 [&_*]:pointer-events-none' : ''
      }`}
      aria-hidden={hidden}
      inert={hidden}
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
      <div className="pointer-events-none flex items-start justify-between gap-3">
        <div className="pointer-events-auto">
          {mobileKey ? (
            <MapKey mobile />
          ) : centered ? null : (
            <div className="hidden md:block">
              <MapKey />
            </div>
          )}
        </div>
        <div className="flex-1" />
        <div className="pointer-events-auto">
          <MapControlStack threeD={threeD} onChangeThreeD={onChangeThreeD} hideZoom={hideZoom} />
        </div>
      </div>
    </div>
  )
}
