'use client'

import Link from 'next/link'
import {useState} from 'react'
import {SearchBar, FilterChipRow, MainFilterChips, ResultsList} from './MapSearch'
import {MapMoreMenu} from './MapMoreMenu'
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
  centered,
  embedded,
}: Props) {
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const outer = embedded
    ? `flex w-full flex-col items-center gap-2 ${centered ? 'md:pl-[416px]' : ''}`
    : `pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40 flex flex-col items-center gap-2 px-4 md:px-6 ${
        centered ? 'md:pl-[416px]' : ''
      }`

  const resultsOpen = searchOpen && state.query.trim()

  return (
    <div className={outer}>
      <div className="pointer-events-auto flex w-full max-w-[920px] flex-col gap-2">
        <div className="tv-glass-1 flex min-h-[48px] flex-col gap-1 rounded-2xl px-2 py-0.5 md:min-h-[52px] md:flex-row md:items-center md:gap-2 md:rounded-full md:px-3 md:py-1.5">
          <div className="flex min-h-10 items-center gap-1.5 md:min-h-11 md:gap-2 md:contents">
            <Link
              href="/"
              className="flex h-11 shrink-0 items-center justify-center rounded-full px-2 md:px-1"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/tom-vanz-logo.png" alt={siteName} width={120} height={40} className="h-5 w-auto md:h-7" />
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
        <div className="hidden md:block">
          <FilterChipRow state={state} onChange={onChange} filterGroups={filterGroups} showMain={false} />
        </div>
        <div
          className={`relative z-0 md:hidden ${moreMenuOpen ? 'pointer-events-none invisible' : ''}`}
          aria-hidden={moreMenuOpen}
        >
          <FilterChipRow state={state} onChange={onChange} filterGroups={filterGroups} />
        </div>
      </div>
      {resultsOpen ? (
        <div className="tv-glass-2 tv-search-panel pointer-events-auto z-30 w-full max-w-[600px] overflow-hidden rounded-3xl">
          <ResultsList
            results={results}
            total={total}
            onPick={(item) => {
              onPick(item)
              onSearchOpenChange(false)
            }}
            variant="panel"
          />
        </div>
      ) : null}
    </div>
  )
}