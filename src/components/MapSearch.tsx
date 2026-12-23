'use client'

import {useEffect, useRef, type Ref} from 'react'
import {PhotoShape} from './shapes'
import {sanityImageAlt, urlFor} from '@/lib/sanity/image'
import {droneColorForPilot, FLIGHT_PATH_COLOR} from '@/lib/flight-color'
import {footRouteDashed, trackColor} from '@/lib/track-color'
import {
  activeFilterCount,
  emptyMapFilters,
  pillBlockedBy,
  type FilterOptions,
  type MapFilterState,
  type PhotoKind,
  type ResultItem,
  type RouteKind,
} from '@/lib/map-filters'
import {
  mainChipFromState,
  stateFromMainChip,
  toggleMapAircraft,
  toggleMapPilot,
  toggleMapSubChip,
  type MainChip,
} from '@/lib/map-chip-filters'
import {formatMapDate} from '@/lib/format-map-date'
import {formatSearchResultMeta, shortenAircraftModel} from '@/lib/map-item-labels'
import {useMediaQuery} from '@/lib/use-media-query'
import {useMounted} from '@/lib/use-mounted'

type FilterProps = {
  state: MapFilterState
  onChange: (next: MapFilterState) => void
}

function routeLegendColor(kind: PhotoKind | RouteKind): string | undefined {
  if (kind === 'bike' || kind === 'hike' || kind === 'run' || kind === 'other') return trackColor(kind)
  return undefined
}

/** The search box. (It never filters the map; it only finds things in the results list.) */
function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-white/75" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3-3" strokeLinecap="round" />
    </svg>
  )
}

export function SearchBar({
  state,
  onChange,
  onFocus,
  inputRef,
  hideNativeClear,
}: FilterProps & {
  onFocus?: () => void
  inputRef?: Ref<HTMLInputElement>
  hideNativeClear?: boolean
}) {
  const mounted = useMounted()
  const narrow = useMediaQuery('(max-width: 767px)')
  const placeholder =
    mounted && narrow ? 'Search' : 'Search photos, routes, and flights'
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <SearchIcon />
      <input
        ref={inputRef}
        type="search"
        value={state.query}
        onChange={(event) => onChange({...state, query: event.target.value})}
        onFocus={onFocus}
        placeholder={placeholder}
        aria-label="Search"
        className={`h-11 min-w-0 flex-1 bg-transparent text-[14px] leading-5 text-white outline-none placeholder:text-white/50 focus:ring-0 md:text-[15px] md:leading-[22px] ${
          hideNativeClear ? '[&::-webkit-search-cancel-button]:hidden' : ''
        }`}
      />
    </div>
  )
}

const MAIN_CHIPS: {id: MainChip; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'flights', label: 'Flights'},
  {id: 'routes', label: 'Routes'},
  {id: 'photos', label: 'Photos'},
]

/** The four main chips (inline in the desktop top bar when `inline` is set). */
export function MainFilterChips({
  state,
  onChange,
  filterGroups,
  className = '',
  mobileGlass,
  mapPassThrough,
}: FilterProps & {
  filterGroups: FilterOptions
  className?: string
  mobileGlass?: boolean
  /** On the map: only pills catch taps; gaps let the map receive drags. */
  mapPassThrough?: boolean
}) {
  const active = mainChipFromState(state)
  return (
    <div
      className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 max-[389px]:gap-x-1 md:gap-x-1 md:gap-y-1 ${mapPassThrough ? 'pointer-events-none w-fit max-w-full pr-[46px]' : ''} ${className}`}
    >
      {MAIN_CHIPS.map((chip) => (
        <Chip
          key={chip.id}
          active={active === chip.id}
          onClick={() => onChange(stateFromMainChip(chip.id, filterGroups, state.query))}
          large
          glass={mobileGlass}
          mapHitTarget={mapPassThrough}
        >
          {chip.label}
        </Chip>
      ))}
      {activeFilterCount(state) > 0 ? (
        <button
          type="button"
          onClick={() => onChange({...emptyMapFilters, query: state.query})}
          className={`h-11 shrink-0 whitespace-nowrap px-1.5 text-[12px] max-[389px]:px-0.5 max-[389px]:text-[11px] font-semibold text-white/75 underline underline-offset-2 md:text-[13px] ${mapPassThrough ? 'pointer-events-auto' : ''}`}
        >
          Clear<span className="max-[439px]:sr-only"> filters</span>
        </button>
      ) : null}
    </div>
  )
}

/** Top-level filter chips (All / Flights / Routes / Photos) plus a second row of sub-choices. */
export function FilterChipRow({
  state,
  onChange,
  filterGroups,
  showMain = true,
  mapPassThrough,
  besideControls,
}: FilterProps & {
  filterGroups: FilterOptions
  showMain?: boolean
  mapPassThrough?: boolean
  /** On the map: sub-filters wrap before the map controls on the right. */
  besideControls?: boolean
}) {
  const active = mainChipFromState(state)
  const hasFlights = active === 'flights'
  const showPhotoSubs = active === 'photos'
  const showRouteSubs = active === 'routes'
  const hasSubs = hasFlights || showPhotoSubs || showRouteSubs

  if (!showMain && !hasSubs) {
    return null
  }

  const rowWrap = `flex flex-wrap gap-x-[3px] gap-y-0 md:gap-x-1 ${mapPassThrough ? 'pointer-events-none w-fit max-w-full' : ''}`

  const subRow = `${rowWrap} ${besideControls ? 'pr-[52px]' : ''}`

  const subPillWithPass = (kind: PhotoKind | RouteKind, label: string) => {
    const chosen = ((state.photoKinds as string[]).includes(kind) || (state.routeKinds as string[]).includes(kind))
    const blockedBy = chosen ? null : pillBlockedBy(state, kind)
    return (
      <Chip
        key={kind}
        sub
        active={chosen}
        disabled={blockedBy !== null}
        title={blockedBy ? `Not available with ${blockedBy}` : undefined}
        accentColor={routeLegendColor(kind)}
        onClick={() => onChange(toggleMapSubChip(state, kind, filterGroups))}
        mapHitTarget={mapPassThrough}
      >
        {label}
      </Chip>
    )
  }

  return (
    <div
      className={`flex flex-col gap-1.5 ${mapPassThrough ? 'pointer-events-none w-fit max-w-full' : 'pointer-events-auto'}`}
    >
      {showMain ? (
        <div className={`${rowWrap} md:tv-chip-row md:rounded-2xl md:p-1 md:bg-transparent`}>
          <MainFilterChips
            state={state}
            onChange={onChange}
            filterGroups={filterGroups}
            mobileGlass
            mapPassThrough={mapPassThrough}
          />
        </div>
      ) : null}
      {hasFlights ? (
        <div className={subRow}>
          {filterGroups.pilots.map((pilot) => (
            <Chip
              key={pilot.value}
              sub
              active={state.pilots.includes(pilot.value)}
              accentColor={droneColorForPilot(pilot.label)}
              onClick={() => onChange(toggleMapPilot(state, pilot.value))}
              mapHitTarget={mapPassThrough}
            >
              {pilot.label}
            </Chip>
          ))}
          {filterGroups.aircraft.map((model) => (
            <Chip
              key={model.value}
              sub
              active={state.aircraft.includes(model.value)}
              onClick={() => onChange(toggleMapAircraft(state, model.value))}
              mapHitTarget={mapPassThrough}
            >
              {shortenAircraftModel(model.label)}
            </Chip>
          ))}
        </div>
      ) : null}
      {showPhotoSubs ? (
        <div className={subRow}>
          {filterGroups.photoKinds.map((pill) => subPillWithPass(pill.kind, pill.label))}
        </div>
      ) : null}
      {showRouteSubs ? (
        <div className={subRow}>
          {filterGroups.routeKinds
            .filter((pill) => pill.kind !== 'flights')
            .map((pill) => subPillWithPass(pill.kind, pill.label))}
        </div>
      ) : null}
    </div>
  )
}

/** The results: a count line, then the list, which scrolls inside its own box (`listRef` is that box). */
export function ResultsList({
  results,
  total,
  onPick,
  listRef,
  countLabel,
  activeKey,
  variant = 'list',
  embedded,
}: {
  results: ResultItem[]
  total: number
  onPick: (item: ResultItem) => void
  listRef?: React.Ref<HTMLDivElement>
  /** Replaces the "N on the map" line (for a stack of photos: "2 of 6"). */
  countLabel?: string
  /** The row to mark as the current one, as `${kind}-${id}` (kept in view). */
  activeKey?: string
  variant?: 'list' | 'panel'
  /** Inside the unified search panel flex column. */
  embedded?: boolean
}) {
  const dark = variant === 'panel'
  const activeRow = useRef<HTMLLIElement | null>(null)
  useEffect(() => {
    activeRow.current?.scrollIntoView({block: 'nearest'})
  }, [activeKey])
  const countLine = (
    <p
      role="status"
      className={`shrink-0 px-4 pb-2 pt-3 text-[13px] font-medium ${dark ? 'text-white/75' : 'text-black/45'}`}
    >
      {countLabel ?? (results.length === total ? `${total} on the map` : `${results.length} of ${total}`)}
    </p>
  )
  const rows = (
    <div
      ref={listRef}
      data-sheet-scroll
      className={`min-h-0 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] ${
        embedded ? 'shrink' : 'flex-1'
      } ${dark ? '' : 'border-t border-black/5'}`}
    >
      <ul>
        {results.length === 0 ? (
          <li className={`px-4 py-8 text-center text-[15px] ${dark ? 'text-white/75' : 'text-black/50'}`}>
            Nothing matches that. Try a place, a month or “longest ride”.
          </li>
        ) : (
          results.map((item) => {
            const date = formatMapDate(item.date)
            const meta = formatSearchResultMeta({label: item.label, date, miles: item.miles, region: item.region})
            return (
              <li
                key={`${item.kind}-${item.id}`}
                ref={`${item.kind}-${item.id}` === activeKey ? activeRow : undefined}
                className={`${item.kind}-${item.id}` === activeKey ? (dark ? 'bg-white/10' : 'bg-black/[0.06]') : undefined}
                aria-current={`${item.kind}-${item.id}` === activeKey ? 'true' : undefined}
              >
                <button
                  type="button"
                  onClick={() => onPick(item)}
                  className={`flex min-h-[72px] w-full items-center gap-3 px-4 py-2 text-left ${
                    dark ? 'hover:bg-white/8 active:bg-white/12' : 'hover:bg-black/[0.04] active:bg-black/[0.07]'
                  }`}
                >
                  <ResultThumb item={item} large />
                  <span className="min-w-0">
                    <span className={`block truncate text-[17px] font-semibold leading-6 ${dark ? 'text-white' : ''}`}>
                      {item.title}
                    </span>
                    <span className={`block truncate text-[13px] ${dark ? 'text-white/75' : 'text-black/50'}`}>
                      {meta}
                    </span>
                  </span>
                </button>
              </li>
            )
          })
        )}
      </ul>
    </div>
  )
  if (embedded) {
    return (
      <div className="flex min-h-0 flex-col overflow-hidden">
        {countLine}
        {rows}
      </div>
    )
  }
  return (
    <>
      {countLine}
      {rows}
    </>
  )
}

/** A photo's thumbnail, or an icon tile when there's no picture (a route's line, or the photo's pin shape). */
function ResultThumb({item, large}: {item: ResultItem; large?: boolean}) {
  const size = large ? 'h-14 w-14 rounded-xl' : 'h-11 w-11 rounded-lg'
  if (item.photo?.asset) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={urlFor(item.photo).width(112).height(112).fit('crop').url()}
        alt={sanityImageAlt(item.photo, item.title)}
        loading="lazy"
        className={`${size} shrink-0 object-cover`}
        style={item.accent ? {boxShadow: `0 0 0 2px #fff, 0 0 0 3px ${item.accent}`} : undefined}
      />
    )
  }
  const droneAccent = item.accent ?? (item.kind === 'flight' ? FLIGHT_PATH_COLOR : undefined)
  if (item.kind === 'flight') {
    return (
      <div
        className={`flex ${size} shrink-0 items-center justify-center`}
        style={{background: `linear-gradient(160deg, ${droneAccent} 0%, #1a1a1a 85%)`}}
        aria-hidden
      >
        <svg viewBox="0 0 44 44" className="h-full w-full">
          <path
            d="M8 28 C16 12, 22 34, 28 20 S36 10, 38 16"
            fill="none"
            stroke="white"
            strokeOpacity="0.9"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      </div>
    )
  }
  if (item.kind === 'track') {
    const color = trackColor(item.activity ?? 'other')
    return (
      <div
        className={`flex ${size} shrink-0 items-center justify-center`}
        style={{background: `linear-gradient(160deg, ${color} 0%, #1a1a1a 85%)`}}
        aria-hidden
      >
        <svg viewBox="0 0 44 44" className="h-full w-full">
          <path
            d="M9 31 C13 14, 20 36, 25 22 S33 12, 35 14"
            fill="none"
            stroke="white"
            strokeOpacity="0.9"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeDasharray={footRouteDashed(item.activity ?? 'other') ? '5 4' : undefined}
          />
          <circle cx="9" cy="31" r="3" fill="white" />
          <circle cx="35" cy="14" r="3" fill="white" />
        </svg>
      </div>
    )
  }
  if (item.accent) {
    return (
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-neutral-900 ring-2 ring-inset ring-white/30"
        style={{color: item.accent, boxShadow: `inset 0 0 0 2px ${item.accent}`}}
        aria-hidden
      >
        <PhotoShape className="h-5 w-5 text-current" />
      </div>
    )
  }
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-neutral-800 text-white" aria-hidden>
      <PhotoShape className="h-5 w-5" />
    </div>
  )
}

function Chip({
  active,
  onClick,
  children,
  sub = false,
  large = false,
  disabled = false,
  title,
  accentColor,
  glass,
  mapHitTarget,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  sub?: boolean
  large?: boolean
  disabled?: boolean
  title?: string
  accentColor?: string
  glass?: boolean
  mapHitTarget?: boolean
}) {
  const look = active
    ? accentColor
      ? 'text-white'
      : 'bg-white text-[#111]'
    : sub
      ? 'bg-white/10 text-white/90 ring-1 ring-inset ring-white/20'
      : glass
        ? 'tv-glass-1 text-white/90'
        : 'bg-white/10 text-white/90'
  const pillSize = large
    ? 'px-3.5 py-1.5 text-[12px] max-[439px]:px-3 max-[389px]:px-2.5 md:px-4 md:py-1.5 md:text-[14px]'
    : sub
      ? 'px-1.5 py-0.5 text-[11px] md:px-2.5 md:py-1 md:text-[12px]'
      : 'px-3 py-1.5 text-[12px] md:px-3.5 md:py-1.5 md:text-[14px]'
  const hit = large ? 'h-11 min-w-11 shrink-0 px-0' : sub ? 'h-8 shrink-0 px-0' : 'h-11 shrink-0 px-0'
  const label =
    accentColor != null ? (
      <span className="flex items-center gap-1">
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full ring-1 ring-white/90"
          style={{backgroundColor: accentColor}}
          aria-hidden
        />
        {children}
      </span>
    ) : (
      children
    )
  const pillStyle =
    active && accentColor
      ? {backgroundColor: accentColor}
      : !active && accentColor
        ? {boxShadow: `inset 0 0 0 1.5px ${accentColor}`}
        : undefined
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      disabled={disabled}
      title={title}
      className={`tv-chip tv-press flex items-center justify-center rounded-full ${hit} ${
        mapHitTarget ? 'pointer-events-auto' : ''
      } ${disabled ? 'cursor-not-allowed opacity-35' : ''}`}
    >
      <span
        style={pillStyle}
        className={`flex items-center justify-center whitespace-nowrap rounded-full font-semibold ${pillSize} ${look}`}
      >
        {label}
      </span>
    </button>
  )
}
