'use client'

import Link from 'next/link'
import {SearchBar, FilterChipRow, ResultsList} from './MapSearch'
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
  const outer = embedded
    ? `flex w-full flex-col items-center gap-2 ${centered ? 'md:pl-[448px]' : ''}`
    : `pointer-events-none absolute inset-x-0 top-[calc(8px+env(safe-area-inset-top))] z-40 flex flex-col items-center gap-2 px-4 md:px-6 ${
        centered ? 'md:pl-[448px]' : ''
      }`

  return (
    <div className={outer}>
      <div className="pointer-events-auto flex w-full max-w-[720px] flex-col gap-2">
        <div className="tv-glass-1 flex min-h-[52px] items-center gap-2 rounded-2xl px-2 py-1.5 md:min-h-14 md:rounded-full md:px-3">
          <Link href="/" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/tom-vanz-logo.png" alt={siteName} width={120} height={40} className="h-7 w-auto md:h-8" />
          </Link>
          <SearchBar
            state={state}
            onChange={onChange}
            onFocus={() => onSearchOpenChange(true)}
          />
        </div>
        <FilterChipRow state={state} onChange={onChange} filterGroups={filterGroups} />
      </div>
      {searchOpen && state.query.trim() ? (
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