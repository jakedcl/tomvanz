'use client'

import Link from 'next/link'
import {useCallback, useEffect, useRef, useState} from 'react'
import {SearchBar, FilterChipRow, MainFilterChips, ResultsList} from './MapSearch'
import {MapMoreMenu} from './MapMoreMenu'
import {CloseIcon} from './CloseIcon'
import {TomVanzLogo} from './TomVanzLogo'
import {useMediaQuery} from '@/lib/use-media-query'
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
  /** Inside MapChrome (not absolutely positioned). */
  embedded?: boolean
}

function syncHeaderClipVar(surface: HTMLDivElement | null, header: HTMLDivElement | null) {
  if (!surface || !header) return
  surface.style.setProperty('--tv-search-panel-header', `${header.offsetHeight}px`)
}

export function MapFloatingBar({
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
  embedded,
}: Props) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const [panelLinger, setPanelLinger] = useState(searchOpen)
  const panelInputRef = useRef<HTMLInputElement | null>(null)
  const panelSurfaceRef = useRef<HTMLDivElement | null>(null)
  const panelHeaderRef = useRef<HTMLDivElement | null>(null)
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const showPanel = searchOpen || panelLinger
  const showCollapsedBar = !showPanel

  const bindPanelSurface = useCallback((node: HTMLDivElement | null) => {
    panelSurfaceRef.current = node
    syncHeaderClipVar(node, panelHeaderRef.current)
  }, [])

  const bindPanelHeader = useCallback((node: HTMLDivElement | null) => {
    panelHeaderRef.current = node
    syncHeaderClipVar(panelSurfaceRef.current, node)
  }, [])

  const openSearch = () => {
    setPanelLinger(true)
    onSearchOpenChange(true)
  }

  const closeSearch = () => onSearchOpenChange(false)

  const finishPanelExit = useCallback(() => {
    setPanelLinger(false)
  }, [])

  const onPanelTransitionEnd = (event: React.TransitionEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    if (!searchOpen && (event.propertyName === 'clip-path' || (reduceMotion && event.propertyName === 'opacity'))) {
      finishPanelExit()
    }
  }

  useEffect(() => {
    if (!searchOpen) return
    const id = window.requestAnimationFrame(() => panelInputRef.current?.focus())
    return () => window.cancelAnimationFrame(id)
  }, [searchOpen])

  useEffect(() => {
    if (!showPanel) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onSearchOpenChange(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showPanel, onSearchOpenChange])

  useEffect(() => {
    if (!showPanel || searchOpen) return
    const ms = reduceMotion ? 140 : 320
    const id = window.setTimeout(finishPanelExit, ms)
    return () => window.clearTimeout(id)
  }, [showPanel, searchOpen, reduceMotion, finishPanelExit])

  const outer = embedded
    ? 'pointer-events-none flex w-full flex-col items-center gap-2'
    : 'pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40 flex flex-col items-center gap-2 px-4 md:px-6'

  return (
    <div className={outer}>
      <div className="pointer-events-none flex w-full max-w-[920px] flex-col gap-2">
        {showCollapsedBar ? (
          <div className="tv-glass-1 pointer-events-auto flex min-h-[48px] flex-col gap-1 rounded-2xl px-2 py-0.5 md:min-h-[52px] md:flex-row md:items-center md:gap-2 md:rounded-full md:px-3 md:py-1.5">
            <div className="flex min-h-10 items-center gap-1.5 md:min-h-11 md:gap-2 md:contents">
              <Link
                href="/"
                className="flex h-11 shrink-0 items-center justify-center rounded-full px-2 md:px-1"
              >
                <TomVanzLogo siteName={siteName} />
              </Link>
              <SearchBar state={state} onChange={onChange} onFocus={openSearch} />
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
            <div className="pointer-events-none hidden md:block">
              <FilterChipRow state={state} onChange={onChange} filterGroups={filterGroups} showMain={false} besideControls />
            </div>
            <div
              className={`pointer-events-none relative z-0 md:hidden ${moreMenuOpen ? 'invisible' : ''}`}
              aria-hidden={moreMenuOpen}
            >
              <FilterChipRow state={state} onChange={onChange} filterGroups={filterGroups} mapPassThrough besideControls />
            </div>
          </>
        ) : null}
      </div>
      {showPanel ? (
        <>
          <button
            type="button"
            aria-label="Close search"
            data-open={searchOpen ? 'true' : 'false'}
            className="tv-search-panel-backdrop pointer-events-auto fixed inset-0 z-20 bg-black/45"
            onClick={closeSearch}
          />
          <div
            ref={bindPanelSurface}
            data-open={searchOpen ? 'true' : 'false'}
            onTransitionEnd={onPanelTransitionEnd}
            className="tv-glass-2 tv-search-panel-surface pointer-events-auto fixed left-1/2 z-30 flex h-auto w-[calc(100vw-32px)] max-w-[min(600px,calc(100vw-32px))] flex-col overflow-hidden rounded-3xl top-[calc(8px+env(safe-area-inset-top))] max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-16px)]"
            role="dialog"
            aria-modal="true"
            aria-label="Search"
          >
            <div
              ref={bindPanelHeader}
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
              countLabel={
                closest
                  ? `No exact match. ${results.length} close ${results.length === 1 ? 'one' : 'ones'}:`
                  : undefined
              }
              total={total}
              onPick={(item) => {
                onPick(item)
                onSearchOpenChange(false)
              }}
              variant="panel"
              embedded
            />
          </div>
        </>
      ) : null}
    </div>
  )
}