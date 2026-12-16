'use client'

import Link from 'next/link'
import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties} from 'react'
import {SearchBar, FilterChipRow, MainFilterChips, ResultsList} from './MapSearch'
import {MapMoreMenu} from './MapMoreMenu'
import {CloseIcon} from './CloseIcon'
import {TomVanzLogo} from './TomVanzLogo'
import {useSearchPanelMotion} from './use-search-panel-motion'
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
  /** Inside MapChrome (not absolutely positioned). */
  embedded?: boolean
}

export function MapFloatingBar({
  siteName,
  state,
  onChange,
  filterGroups,
  results,
  total,
  onPick,
  searchOpen,
  onSearchOpenChange,
  embedded,
}: Props) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const panelInputRef = useRef<HTMLInputElement | null>(null)
  const panelHeaderRef = useRef<HTMLDivElement | null>(null)
  const panelSurfaceRef = useRef<HTMLDivElement | null>(null)
  const [headerPx, setHeaderPx] = useState(56)
  const [panelHeight, setPanelHeight] = useState<number | undefined>()
  const {visible: panelVisible, motion: panelMotion} = useSearchPanelMotion(searchOpen)

  const closeSearch = () => onSearchOpenChange(false)
  const showCollapsedBar = !searchOpen && !panelVisible

  useEffect(() => {
    if (!searchOpen) return
    const id = window.requestAnimationFrame(() => panelInputRef.current?.focus())
    return () => window.cancelAnimationFrame(id)
  }, [searchOpen])

  useEffect(() => {
    if (!panelVisible) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onSearchOpenChange(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panelVisible, onSearchOpenChange])

  useLayoutEffect(() => {
    if (!panelVisible || !panelHeaderRef.current) return
    const headerEl = panelHeaderRef.current
    const id = requestAnimationFrame(() => setHeaderPx(headerEl.offsetHeight))
    return () => cancelAnimationFrame(id)
  }, [panelVisible, panelMotion])

  useLayoutEffect(() => {
    if (!panelVisible || panelMotion !== 'open') return
    const el = panelSurfaceRef.current
    if (!el) return
    const sync = () => setPanelHeight(el.scrollHeight)
    const id = requestAnimationFrame(sync)
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    return () => {
      cancelAnimationFrame(id)
      observer.disconnect()
    }
  }, [panelVisible, panelMotion, results, total, state.query, state])

  const panelStyle = {
    '--tv-search-panel-header': `${headerPx}px`,
    ...(panelMotion === 'open' && panelHeight !== undefined ? {height: panelHeight} : {}),
  } as CSSProperties

  const outer = embedded
    ? 'flex w-full flex-col items-center gap-2'
    : 'pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40 flex flex-col items-center gap-2 px-4 md:px-6'

  return (
    <div className={outer}>
      <div className="pointer-events-auto flex w-full max-w-[920px] flex-col gap-2">
        {showCollapsedBar ? (
          <div className="tv-glass-1 flex min-h-[48px] flex-col gap-1 rounded-2xl px-2 py-0.5 md:min-h-[52px] md:flex-row md:items-center md:gap-2 md:rounded-full md:px-3 md:py-1.5">
            <div className="flex min-h-10 items-center gap-1.5 md:min-h-11 md:gap-2 md:contents">
              <Link
                href="/"
                className="flex h-11 shrink-0 items-center justify-center rounded-full px-2 md:px-1"
              >
                <TomVanzLogo siteName={siteName} />
              </Link>
              <SearchBar
                state={state}
                onChange={onChange}
                onFocus={() => onSearchOpenChange(true)}
              />
              <MainFilterChips
                state={state}
                onChange={onChange}
                filterGroups={filterGroups}
                className="hidden shrink-0 md:flex"
              />
              <MapMoreMenu onOpenChange={setMoreMenuOpen} />
            </div>
          </div>
        ) : null}
        {showCollapsedBar ? (
          <>
            <div className="hidden md:block">
              <FilterChipRow state={state} onChange={onChange} filterGroups={filterGroups} showMain={false} />
            </div>
            <div
              className={`relative z-0 md:hidden ${moreMenuOpen ? 'pointer-events-none invisible' : ''}`}
              aria-hidden={moreMenuOpen}
            >
              <FilterChipRow state={state} onChange={onChange} filterGroups={filterGroups} />
            </div>
          </>
        ) : null}
      </div>
      {panelVisible ? (
        <>
          <button
            type="button"
            aria-label="Close search"
            data-motion={panelMotion}
            className="tv-search-panel-backdrop pointer-events-auto fixed inset-0 z-20 bg-black/45"
            onClick={closeSearch}
          />
          <div
            ref={panelSurfaceRef}
            data-motion={panelMotion}
            style={panelStyle}
            className="tv-glass-2 tv-search-panel-surface pointer-events-auto fixed left-1/2 z-30 flex h-auto w-[calc(100vw-32px)] max-w-[min(600px,calc(100vw-32px))] flex-col overflow-hidden rounded-3xl top-[calc(8px+env(safe-area-inset-top))] max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-16px)]"
            role="dialog"
            aria-modal="true"
            aria-label="Search"
            aria-hidden={!searchOpen && panelMotion === 'exit'}
          >
            <div
              ref={panelHeaderRef}
              className="flex shrink-0 items-center gap-1 border-b border-white/10 px-2 py-2 md:gap-2 md:px-3"
            >
              <Link
                href="/"
                className="flex h-11 shrink-0 items-center justify-center rounded-full px-2"
              >
                <TomVanzLogo siteName={siteName} className="h-5 w-auto md:h-6" />
              </Link>
              <SearchBar
                inputRef={panelInputRef}
                state={state}
                onChange={onChange}
                hideNativeClear
              />
              <MapMoreMenu onOpenChange={setMoreMenuOpen} />
              <button
                type="button"
                onClick={closeSearch}
                aria-label="Close search"
                className="tv-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/90 hover:bg-white/10"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="tv-search-panel-body flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="shrink-0 overflow-x-auto overscroll-x-contain border-b border-white/10 px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:overflow-visible">
                <div className="flex min-w-min flex-col gap-1.5 md:min-w-0">
                  <MainFilterChips
                    state={state}
                    onChange={onChange}
                    filterGroups={filterGroups}
                    mobileGlass
                    className="flex-nowrap max-md:w-max"
                  />
                  <FilterChipRow
                    state={state}
                    onChange={onChange}
                    filterGroups={filterGroups}
                    showMain={false}
                  />
                </div>
              </div>
              <ResultsList
                results={results}
                total={total}
                onPick={(item) => {
                  onPick(item)
                  onSearchOpenChange(false)
                }}
                variant="panel"
                embedded
              />
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}