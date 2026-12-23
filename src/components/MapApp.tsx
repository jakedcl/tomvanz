'use client'

import {useCallback, useDeferredValue, useEffect, useMemo, useRef, useState} from 'react'
import dynamic from 'next/dynamic'
import {DetailsPanel, SheetPeekHeader} from './MapPanel'
import {MapSheet} from './MapSheet'
import {MapStrip} from './MapStrip'
import {MapChrome} from './MapChrome'
import {desktopMapInsetLeft, MapDetailPanel} from './MapDetailPanel'
import {ReplayBar} from './ReplayBar'
import {focusBottomInset} from '@/lib/map-focus'
import {snapHeights, type SnapName} from '@/lib/sheet-snap'
import {useMediaQuery} from '@/lib/use-media-query'
import {useMounted} from '@/lib/use-mounted'
import {ReplayController} from '@/lib/flyover/replay-controller'
import {useReplayState} from './ReplayControls'
import {trackMiles} from '@/lib/track-mileage'
import {viewportStripItems, type ViewportBounds} from '@/lib/map-viewport-strip'
import {
  searchMap,
  emptyMapFilters,
  filterOptions,
  normalizeMapFilters,
  resultList,
  samePills,
  visibleOnMap,
  type MapFilterState,
  type ResultItem,
} from '@/lib/map-filters'
import {mainChipFromState} from '@/lib/map-chip-filters'
import type {BunchMember} from '@/lib/map-bunch'
import type {MapData, SelectedItem} from '@/lib/sanity/types'

const MapCanvas = dynamic(() => import('./MapCanvas').then((mod) => mod.MapCanvas), {
  ssr: false,
  loading: () => (
    <div className="tv-map-loading flex h-full w-full flex-col items-center justify-center gap-4 text-[15px] text-white/75">
      <div className="tv-skeleton h-4 w-32 rounded-full" aria-hidden />
      <p>Loading map</p>
    </div>
  ),
})


function selectedInMapData(sel: SelectedItem, mapData: MapData): boolean {
  if (sel.kind === 'track') return mapData.tracks.some((t) => t._id === sel.id)
  if (sel.kind === 'flight') return mapData.flights.some((f) => f._id === sel.id)
  return mapData.pins.some((p) => p._id === sel.id)
}

type Props = {
  data: MapData
  /** Set when the page was opened from a shared link. */
  initialSelected?: SelectedItem | null
  /** The map data couldn't be loaded from Sanity (the map still opens, empty). */
  loadFailed?: boolean
}

export function MapApp({data: allData, initialSelected = null, loadFailed = false}: Props) {
  const siteName = allData.name || 'Tom Vanz'
  const [selected, setSelected] = useState<SelectedItem | null>(initialSelected)
  // Wide screens get a sidebar beside the map; narrow ones get a bottom sheet over it.
  const mounted = useMounted()
  const isDesktopMq = useMediaQuery('(min-width: 768px)')
  const isDesktop = mounted && isDesktopMq
  const [snap, setSnap] = useState<SnapName>(initialSelected ? 'half' : 'peek')
  // The pills and the search text are kept apart: only the pills decide what the map shows, and a pills object that
  // hasn't changed keeps the same identity however much is typed, so typing never redraws the map.
  const [pills, setPills] = useState<MapFilterState>(emptyMapFilters)
  const [query, setQuery] = useState('')
  const [fitLinesRequest, setFitLinesRequest] = useState(0)
  const [pileMembers, setPileMembers] = useState<BunchMember[] | null>(null)
  const mapFilters = useMemo(() => ({...pills, query}), [pills, query])
  const setMapFilters = useCallback(
    (next: MapFilterState) => {
      const normalized = normalizeMapFilters(next)
      setQuery(normalized.query)
      if (samePills(pills, normalized)) return
      const nextPills = {...normalized, query: ''}
      setPills(nextPills)
      // Choosing Flights or Routes brings them all into view (their sub-filters leave the map where it is).
      const chip = mainChipFromState(nextPills)
      if ((chip === 'flights' || chip === 'routes') && chip !== mainChipFromState(pills)) {
        setPileMembers(null)
        setFitLinesRequest((count) => count + 1)
      }
      setSelected((sel) => (sel && selectedInMapData(sel, visibleOnMap(allData, nextPills)) ? sel : null))
    },
    [allData, pills],
  )
  // The map follows the pills a beat later, so it doesn't re-fit while they are being changed.
  const deferredPills = useDeferredValue(pills)
  const deferredFitLines = useDeferredValue(fitLinesRequest)
  const data = useMemo(() => visibleOnMap(allData, deferredPills), [allData, deferredPills])
  const options = useMemo(() => filterOptions(allData), [allData])
  const search = useMemo(() => searchMap(allData, mapFilters), [allData, mapFilters])
  const results = useMemo(
    () => resultList(search.shown, (track) => trackMiles(track), allData.flights, search.rank),
    [allData, search],
  )
  const selectedStillVisible = useMemo(() => {
    if (!selected) return false
    if (selected.kind === 'track') return data.tracks.some((item) => item._id === selected.id)
    if (selected.kind === 'flight') return data.flights.some((item) => item._id === selected.id)
    return data.pins.some((item) => item._id === selected.id)
  }, [selected, data])
  const card = selectedStillVisible ? selected : null
  const [pileIndex, setPileIndex] = useState(0)
  const [mapFailed, setMapFailed] = useState(false)
  const [threeD, setThreeD] = useState(false)
  const [hint, setHint] = useState<'touch' | 'mouse' | null>(null)
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [panelHeight, setPanelHeight] = useState(0)
  const onPanelHeight = useCallback((height: number) => setPanelHeight(height), [])
  const [layoutHeight, setLayoutHeight] = useState(0)
  const [layoutWidth, setLayoutWidth] = useState(0)
  useEffect(() => {
    const read = () => {
      setLayoutHeight(window.innerHeight)
      setLayoutWidth(window.innerWidth)
    }
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])
  const [panelPhotoExpanded, setPanelPhotoExpanded] = useState(false)
  const [desktopPanelMeasuredWidth, setDesktopPanelMeasuredWidth] = useState(0)
  const onDesktopPanelWidth = useCallback((widthPx: number) => {
    setDesktopPanelMeasuredWidth(widthPx)
  }, [])
  const [searchOpen, setSearchOpen] = useState(false)
  const onSearchOpenChange = useCallback(
    (open: boolean) => {
      setSearchOpen(open)
      if (open) {
        setSelected(null)
        setPileMembers(null)
        if (!isDesktop) setSnap('peek')
      }
    },
    [isDesktop],
  )
  const [chromeHeight, setChromeHeight] = useState(0)
  const onChromeHeight = useCallback((height: number) => setChromeHeight(height), [])
  const [chromeBottom, setChromeBottom] = useState(0)
  /** The search bar alone: the desktop details panel sits right under it, clear of the controls on the right. */
  const [barHeight, setBarHeight] = useState(0)
  const onChromeBottom = useCallback((px: number) => setChromeBottom(px), [])
  const [mapZoom, setMapZoom] = useState<{zoomIn: () => void; zoomOut: () => void} | null>(null)
  const [mapAttribution, setMapAttribution] = useState<{toggle: () => void} | null>(null)
  const [viewportBounds, setViewportBounds] = useState<ViewportBounds | null>(null)
  const onViewportChange = useCallback((bounds: ViewportBounds) => setViewportBounds(bounds), [])
  const uiHistoryRef = useRef<{selected: SelectedItem | null}>({selected: null})
  // The replay of the open flight or route. The panel's controls and charts drive it; the map draws it.
  const [replay] = useState(() => new ReplayController())
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => replay.setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => {
      query.removeEventListener('change', update)
      replay.load(null)
    }
  }, [replay])

  useEffect(() => () => {
    if (hintTimer.current) clearTimeout(hintTimer.current)
  }, [])

  const changeThreeD = (next: boolean) => {
    setThreeD(next)
    if (hintTimer.current) clearTimeout(hintTimer.current)
    if (!next) {
      setHint(null)
      return
    }
    setHint(window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse')
    hintTimer.current = setTimeout(() => setHint(null), 5000)
  }

  // Tilting the map by hand turns 3D on. No how-to hint: they clearly know how to move around.
  const startThreeDFromGesture = useCallback(() => setThreeD(true), [])

  const replayPrepareRef = useRef<(() => Promise<void>) | null>(null)
  const [replayPreparing, setReplayPreparing] = useState(false)

  const startReplay = useCallback(async () => {
    if (replayPreparing) return
    if (replay.getState().playing) {
      replay.pause()
      return
    }
    setReplayPreparing(true)
    try {
      changeThreeD(true)
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      })
      await replayPrepareRef.current?.()
      replay.play()
    } finally {
      setReplayPreparing(false)
    }
  }, [replay, replayPreparing])

  // Any new selection (or a tap on empty map) closes the pile strip.
  // On a phone, choosing something raises the sheet to show it.
  const select = useCallback((item: SelectedItem | null) => {
    setPileMembers(null)
    setPanelPhotoExpanded(false)
    setSelected(item)
    if (item) setSnap('half')
    else setSnap('peek')
  }, [])

  const navigateBack = useCallback(() => {
    window.history.back()
  }, [])

  const openPile = useCallback((members: BunchMember[]) => {
    setSelected(null)
    setSnap('peek')
    setPileIndex(0)
    setPileMembers(members)
  }, [])

  // Moving the map by hand lowers the sheet so the map is clear.
  const lowerSheet = useCallback(() => setSnap('peek'), [])
  // Push history entries when layers open so browser / gesture back closes the map UI first.
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.delete('photo')
    url.searchParams.delete('track')
    url.searchParams.delete('flight')
    if (selected) {
      const key = selected.kind === 'pin' ? 'photo' : selected.kind === 'flight' ? 'flight' : 'track'
      url.searchParams.set(key, selected.id)
    }
    const nextUrl = url.toString()
    const prev = uiHistoryRef.current
    const openedDetail = Boolean(selected && !prev.selected)
    if (openedDetail) {
      window.history.pushState({tvMap: true}, '', nextUrl)
    } else {
      window.history.replaceState(window.history.state, '', nextUrl)
    }
    uiHistoryRef.current = {selected}
  }, [selected])

  useEffect(() => {
    const onPop = () => {
      if (selected) {
        setSelected(null)
        if (!isDesktop) setSnap('peek')
        uiHistoryRef.current = {selected: null}
      }
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [selected, isDesktop])

  const onPhotoExpandedChange = useCallback(
    (expanded: boolean) => {
      setPanelPhotoExpanded(expanded)
      if (!isDesktop && expanded) setSnap('half')
    },
    [isDesktop],
  )

  const pickResult = useCallback(
    (item: ResultItem) => {
      setSearchOpen(false)
      select(
        item.kind === 'pin'
          ? {kind: 'pin', id: item.id, fly: true}
          : item.kind === 'flight'
            ? {kind: 'flight', id: item.id, fly: true}
            : {kind: 'track', id: item.id, fly: true},
      )
    },
    [select],
  )

  const total = allData.tracks.length + allData.flights.length + allData.pins.length
  const matching = data.tracks.length + data.flights.length + data.pins.length

  // What the panel shows: the selected item's details, or the pills and the results list.
  const details = card ? (
    <DetailsPanel
      data={data}
      flightsForPilot={allData.flights}
      selected={card}
      sheetBody={!isDesktop}
      sheetSnap={!isDesktop ? snap : undefined}
      onPhotoExpandedChange={onPhotoExpandedChange}
      onBack={navigateBack}
      replay={replay}
      // Dragging along a profile moves the replay marker there (and pauses it).
      onFlightScrub={(sample) => {
        if (sample) replay.seekSeconds(sample.t - (replay.getTrack()?.sourceT0 ?? 0))
      }}
      onRouteScrub={(point) => {
        if (point) replay.seekFraction(point.fraction)
      }}
      onPlay={startReplay}
      replayPreparing={replayPreparing}
      onOpenPhoto={(id) => select({kind: 'pin', id})}
      onOpenItem={select}
    />
  ) : null
  const stripFiltered = search.shown
  const stripItems = useMemo(() => {
    if (!viewportBounds) return []
    return viewportStripItems(allData, stripFiltered, viewportBounds, results)
  }, [allData, stripFiltered, viewportBounds, results])
  const stripMatchCount = results.length
  const stripEmptyInView = Boolean(viewportBounds && stripItems.length === 0 && stripMatchCount > 0)
  const desktopPanelOpen = Boolean(isDesktop && card)
  const desktopInsetLeft = desktopPanelOpen
    ? desktopPanelMeasuredWidth > 0
      ? Math.round(desktopPanelMeasuredWidth) + 32
      : desktopMapInsetLeft(
          layoutWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280),
          true,
          panelPhotoExpanded,
          card?.kind === 'pin',
        )
    : 0
  const showViewportStrip =
    Boolean(viewportBounds) &&
    stripMatchCount > 0 &&
    !card &&
    !(pileMembers && pileMembers.length > 1) &&
    !searchOpen
  const replayUi = useReplayState(replay)
  const topChromeInset = chromeHeight
  const replayInSheet = !isDesktop && Boolean(card) && (snap === 'half' || snap === 'full')
  const showReplayBar =
    !isDesktop && replayUi.hasTrack && replayUi.visible && !replayInSheet && !searchOpen
  const noticeTop = `calc(${topChromeInset + 16}px + env(safe-area-inset-top))`
  const chromeStyle: Record<string, string> = {}
  if (barHeight > 0) chromeStyle['--tv-bar-height'] = `${barHeight}px`
  if (topChromeInset > 0) {
    chromeStyle['--tv-chrome-bottom'] = `${topChromeInset}px`
  }

  const mobileSheetVisible = !isDesktop && card && !searchOpen
  const sheetInset = mobileSheetVisible ? panelHeight : 0
  const mobileSnapHeights = useMemo(
    () => snapHeights(layoutHeight || 844, 0, chromeBottom),
    [layoutHeight, chromeBottom],
  )
  const mapFitBottomInset =
    !isDesktop && card && !searchOpen
      ? focusBottomInset(sheetInset, true, mobileSnapHeights[snap])
      : sheetInset

  return (
    <div
      className="relative h-full w-full overflow-hidden overscroll-none bg-[#0a0a0b] text-white"
      data-strip={pileMembers && pileMembers.length > 1 && !card ? 'true' : 'false'}
      data-detail-open={card ? 'true' : 'false'}
      data-search-open={searchOpen ? 'true' : 'false'}
      data-hide-zoom={searchOpen ? 'true' : undefined}
      data-map-ui
      style={Object.keys(chromeStyle).length > 0 ? chromeStyle : undefined}
    >
      <div className="absolute inset-0">
        {mapFailed ? (
          <div className="flex h-full items-center justify-center text-[14px] text-black/70">
            Couldn’t load the map.
          </div>
        ) : (
          <MapCanvas
            data={data}
            flightsForPilot={allData.flights}
            threeD={threeD}
            onThreeDGesture={startThreeDFromGesture}
            selected={card}
            highlightId={
              pileMembers?.[pileIndex]?.kind === 'pin' ? pileMembers[pileIndex]!.id : null
            }
            onSelect={select}
            onPile={openPile}
            pileMembers={pileMembers}
            fitLinesRequest={deferredFitLines}
            onMapError={() => setMapFailed(true)}
            // On a phone the sheet covers the bottom of the map; keep what's selected clear of it.
            panelHeight={!isDesktop ? mapFitBottomInset : 0}
            desktopInsetLeft={desktopInsetLeft}
            topChromeInset={topChromeInset}
            suppressPinPopup={
              card?.kind === 'pin' && (isDesktop || (!isDesktop && sheetInset > 0))
            }
            replay={replay}
            onRequestThreeD={changeThreeD}
            onUserPan={lowerSheet}
            showNavigationZoom={!isDesktop}
            onRegisterZoom={setMapZoom}
            onRegisterAttribution={setMapAttribution}
            onViewportChange={onViewportChange}
            onRegisterReplayPrepare={(api) => {
              replayPrepareRef.current = api?.prepare ?? null
            }}
          />
        )}
        {!mapFailed && loadFailed ? (
          <p
            role="status"
            className="tv-glass-2 absolute inset-x-4 z-10 mx-auto w-fit max-w-[360px] px-4 py-3 text-center text-[15px] leading-snug text-white/90"
            style={{top: noticeTop}}
          >
            Couldn’t load the latest map data right now.{' '}
            <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>
              Reload
            </button>
          </p>
        ) : null}
        {!mapFailed && !loadFailed && total === 0 ? (
          <p
            className="tv-glass-1 pointer-events-none absolute left-4 z-10 rounded-full px-4 py-2 text-[15px] text-white/75"
            style={{top: noticeTop}}
          >
            Nothing mapped yet.
          </p>
        ) : null}
        {!mapFailed && !loadFailed && total > 0 && matching === 0 ? (
          <div className="pointer-events-none absolute inset-x-4 z-10 flex flex-col items-start gap-3" style={{top: noticeTop}}>
            <p className="tv-glass-1 pointer-events-auto rounded-full px-4 py-2 text-[15px] text-white/75">Nothing matches your filters.</p>
            <button
              type="button"
              onClick={() => setMapFilters({...emptyMapFilters, query})}
              className="tv-glass-1 tv-press pointer-events-auto min-h-11 rounded-full px-4 text-[15px] font-semibold"
            >
              Clear filters
            </button>
          </div>
        ) : null}
        {hint ? (
          <div
            role="status"
            className="tv-hint pointer-events-none absolute inset-x-0 bottom-[calc(100px+env(safe-area-inset-bottom))] z-10 flex justify-center px-14 md:bottom-16"
          >
            <p className="max-w-[340px] rounded-2xl bg-black/80 px-4 py-2.5 text-center text-[13px] leading-snug text-white shadow-lg backdrop-blur-md">
              {hint === 'touch'
                ? 'Drag with two fingers up or down to tilt, twist to rotate, pinch to zoom.'
                : 'Right-click and drag (or Ctrl + drag) to tilt and rotate. Scroll to zoom.'}
            </p>
          </div>
        ) : null}
        {pileMembers && pileMembers.length > 1 && !card ? (
          <MapStrip
            mode="pile"
            data={data}
            members={pileMembers}
            index={pileIndex}
            onIndexChange={setPileIndex}
            onOpen={(member) =>
              select(
                member.kind === 'pin'
                  ? {kind: 'pin', id: member.id}
                  : member.kind === 'flight'
                    ? {kind: 'flight', id: member.id, fly: true}
                    : {kind: 'track', id: member.id, fly: true},
              )
            }
            onClose={() => select(null)}
            bottomOffset={isDesktop ? 0 : sheetInset}
          />
        ) : null}
        {showReplayBar ? (
          <ReplayBar
            replay={replay}
            onPlay={startReplay}
            preparing={replayPreparing}
            className={`absolute z-40 max-md:inset-x-3 md:z-30 ${
              !isDesktop
                ? 'bottom-[calc(10px+env(safe-area-inset-bottom))] md:inset-x-4 md:bottom-[calc(12px+env(safe-area-inset-bottom))]'
                : 'right-6 top-28 max-w-[min(480px,calc(100vw-32px))]'
            }`}
            style={!isDesktop && sheetInset > 0 ? {bottom: sheetInset + 12} : undefined}
          />
        ) : null}
      </div>

      <MapChrome
        siteName={siteName}
        state={mapFilters}
        onChange={setMapFilters}
        filterGroups={options}
        results={results}
        closest={search.closest}
        total={total}
        onPick={pickResult}
        searchOpen={searchOpen}
        onSearchOpenChange={onSearchOpenChange}
        threeD={threeD}
        onChangeThreeD={changeThreeD}
        hideZoom={searchOpen}
        onHeightChange={onChromeHeight}
        onChromeBottom={onChromeBottom}
        onBarHeight={setBarHeight}
        onZoomIn={mapZoom ? () => mapZoom.zoomIn() : undefined}
        onZoomOut={mapZoom ? () => mapZoom.zoomOut() : undefined}
        showDesktopZoom={isDesktop}
        onToggleAttribution={mapAttribution ? () => mapAttribution.toggle() : undefined}
      />

      <MapStrip
        mode="viewport"
        items={stripItems}
        emptyInView={stripEmptyInView}
        onOpen={select}
        hidden={!showViewportStrip}
        data={allData}
      />

      {isDesktop ? (
        <MapDetailPanel
          open={desktopPanelOpen}
          isPhoto={card?.kind === 'pin'}
          photoExpanded={panelPhotoExpanded}
          onWidthChange={onDesktopPanelWidth}
        >
          {desktopPanelOpen ? details : null}
        </MapDetailPanel>
      ) : null}

      {!isDesktop && card && !searchOpen ? (
        <MapSheet
          snap={snap}
          onSnapChange={setSnap}
          onHeightChange={onPanelHeight}
          topChromeBottom={chromeBottom}
          fitToContent
          peekHeader={<SheetPeekHeader data={data} selected={card} onBack={navigateBack} />}
        >
          {details}
        </MapSheet>
      ) : null}
    </div>
  )
}

