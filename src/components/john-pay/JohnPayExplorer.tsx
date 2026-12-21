'use client'

import {PayMapPanelLazy} from '@/components/john-pay/PayMapLazy'
import {SearchBar} from '@/components/john-pay/SearchBar'
import {UnifiedSearchView} from '@/components/john-pay/UnifiedSearchView'
import {ViewModeToggle} from '@/components/john-pay/ViewModeToggle'
import {starterChipsForDataset} from '@/lib/john-pay/starter-chips'
import {useJohnPayChunks} from '@/lib/john-pay/use-john-pay-chunks'
export type {JohnPayPublicBundle} from '@/lib/john-pay/john-pay-bundle'
import {
  DATASET_TAB_OPTIONS,
  datasetTabForKind,
  JOBS_SUBFILTER_OPTIONS,
  sportsContractSearchRecords,
  visibleFederalSubFilters,
  visibleHealthcareSubFilters,
  visibleNyNjSubFilters,
  visiblePoliticsSubFilters,
  visibleSchoolsSubFilters,
  visibleSportsSubFilters,
  visibleUnionsSubFilters,
  zipIncomeSearchRecords,
  HEALTHCARE_SUBFILTER_OPTIONS,
  POLITICS_SUBFILTER_OPTIONS,
  SCHOOLS_SUBFILTER_OPTIONS,
  type DatasetFilter,
  type FederalSubFilter,
  type HealthcareSubFilter,
  type JobsSubFilter,
  type NyNjSubFilter,
  type PoliticsSubFilter,
  type SchoolsSubFilter,
  type SportsSubFilter,
  type UnionsSubFilter,
} from '@/lib/john-pay/unified-search-logic'
import {listAllBlsJobOptions} from '@/lib/john-pay/bls-job-options'
import type {UnifiedSearchIndex, UnifiedSearchKind, UnifiedSearchRecord} from '@/lib/john-pay/types'
import {useEffect, useMemo, useState} from 'react'

type ViewMode = 'list' | 'map'

export type PayDetailState = {
  kind: UnifiedSearchKind
  detailKey: string
  companyRoleKey?: string
}
type DetailState = PayDetailState | null

export function JohnPayExplorer() {
  const chunks = useJohnPayChunks()
  const {
    shellReady,
    manifestError,
    index,
    manifest,
    publicBundle,
    lookups,
    citiesMap,
    mapLayers,
    loadTabChunk,
    ensureAllRecords,
    ensureMap,
    ensureZip,
    ensureSports,
    tabRecordsById,
    tabLoading,
    allRecords,
    homePool,
    zipSlimRows,
    sportsSlimRows,
    zipLoading,
    sportsLoading,
    mapLoading,
    allLoading,
  } = chunks
  const [query, setQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [dataset, setDataset] = useState<DatasetFilter>('all')
  const [nyNjSub, setNyNjSub] = useState<NyNjSubFilter>('all')
  const [jobsSub, setJobsSub] = useState<JobsSubFilter>('all')
  const [federalSub, setFederalSub] = useState<FederalSubFilter>('all')
  const [unionsSub, setUnionsSub] = useState<UnionsSubFilter>('all')
  const [sportsSub, setSportsSub] = useState<SportsSubFilter>('all')
  const [healthcareSub, setHealthcareSub] = useState<HealthcareSubFilter>('all')
  const [schoolsSub, setSchoolsSub] = useState<SchoolsSubFilter>('all')
  const [politicsSub, setPoliticsSub] = useState<PoliticsSubFilter>('all')
  const [detail, setDetail] = useState<DetailState>(null)
  const [detailReturn, setDetailReturn] = useState<PayDetailState | null>(null)

  const needsZipSlim =
    dataset === 'zip' ||
    detail?.kind === 'zip-income' ||
    (viewMode === 'map' && Boolean(mapLayers.irsZip?.points?.length))
  const needsSportsSlim = dataset === 'sports' || detail?.kind === 'sports-contract'

  useEffect(() => {
    if (viewMode === 'map') void ensureMap()
  }, [viewMode, ensureMap])

  useEffect(() => {
    if (needsZipSlim) void ensureZip()
  }, [needsZipSlim, ensureZip])

  useEffect(() => {
    if (needsSportsSlim) void ensureSports()
  }, [needsSportsSlim, ensureSports])

  useEffect(() => {
    if (dataset !== 'all') void loadTabChunk(dataset)
  }, [dataset, loadTabChunk])

  useEffect(() => {
    if (!detail) return
    const tab = datasetTabForKind(detail.kind)
    if (tab) void loadTabChunk(tab)
    if (detail.kind === 'zip-income') void ensureZip()
    if (detail.kind === 'sports-contract') void ensureSports()
  }, [detail, loadTabChunk, ensureZip, ensureSports])

  useEffect(() => {
    if (query.trim()) void ensureAllRecords()
  }, [query, ensureAllRecords])

  const zipSearchLoading = needsZipSlim && zipLoading
  const sportsSearchLoading = needsSportsSlim && sportsLoading

  const zipSearchRecords = useMemo((): UnifiedSearchRecord[] | null => {
    if (!zipSlimRows) return null
    return zipIncomeSearchRecords(zipSlimRows, publicBundle.irsZip.taxYear)
  }, [zipSlimRows, publicBundle.irsZip.taxYear])

  const sportsSearchRecords = useMemo((): UnifiedSearchRecord[] | null => {
    if (!sportsSlimRows) return null
    return sportsContractSearchRecords(sportsSlimRows)
  }, [sportsSlimRows])

  const subfilterRecords = useMemo(() => {
    if (allRecords) return allRecords
    if (dataset !== 'all' && tabRecordsById[dataset]?.length) return tabRecordsById[dataset]!
    return homePool
  }, [allRecords, dataset, tabRecordsById, homePool])

  const unifiedForView = useMemo((): UnifiedSearchIndex => {
    let records: UnifiedSearchRecord[]
    if (dataset === 'zip') records = zipSearchRecords ?? []
    else if (dataset === 'sports')
      records = sportsSearchRecords ?? tabRecordsById.sports ?? []
    else if (dataset === 'all') {
      records = query.trim() ? (allRecords ?? []) : (allRecords ?? homePool)
    } else records = tabRecordsById[dataset] ?? []
    return {...publicBundle.unified, records}
  }, [
    query,
    dataset,
    zipSearchRecords,
    sportsSearchRecords,
    allRecords,
    homePool,
    tabRecordsById,
    publicBundle.unified,
  ])

  const visibleUnionsSubs = useMemo(
    () => visibleUnionsSubFilters(subfilterRecords, query),
    [subfilterRecords, query],
  )

  const visibleSportsSubs = useMemo(
    () => visibleSportsSubFilters(subfilterRecords, sportsSearchRecords, query),
    [subfilterRecords, sportsSearchRecords, query],
  )

  const visibleNyNjSubs = useMemo(
    () => visibleNyNjSubFilters(subfilterRecords, query),
    [subfilterRecords, query],
  )

  const visibleFederalSubs = useMemo(
    () => visibleFederalSubFilters(subfilterRecords, query),
    [subfilterRecords, query],
  )

  const visibleHealthcareSubs = useMemo(
    () => visibleHealthcareSubFilters(subfilterRecords, query),
    [subfilterRecords, query],
  )
  const visibleSchoolsSubs = useMemo(
    () => visibleSchoolsSubFilters(subfilterRecords, query),
    [subfilterRecords, query],
  )
  const visiblePoliticsSubs = useMemo(
    () => visiblePoliticsSubFilters(subfilterRecords, query),
    [subfilterRecords, query],
  )

  const effectiveUnionsSub: UnionsSubFilter = visibleUnionsSubs.some((o) => o.id === unionsSub)
    ? unionsSub
    : 'all'
  const effectiveSportsSub: SportsSubFilter = visibleSportsSubs.some((o) => o.id === sportsSub)
    ? sportsSub
    : 'all'
  const effectiveNyNjSub: NyNjSubFilter = visibleNyNjSubs.some((o) => o.id === nyNjSub)
    ? nyNjSub
    : 'all'
  const effectiveFederalSub: FederalSubFilter = visibleFederalSubs.some((o) => o.id === federalSub)
    ? federalSub
    : 'all'
  const effectiveHealthcareSub: HealthcareSubFilter = visibleHealthcareSubs.some(
    (o) => o.id === healthcareSub,
  )
    ? healthcareSub
    : 'all'
  const effectiveSchoolsSub: SchoolsSubFilter = visibleSchoolsSubs.some((o) => o.id === schoolsSub)
    ? schoolsSub
    : 'all'
  const effectivePoliticsSub: PoliticsSubFilter = visiblePoliticsSubs.some((o) => o.id === politicsSub)
    ? politicsSub
    : 'all'

  const setPayDetail = (next: DetailState) => {
    if (!next) {
      if (detailReturn) {
        setDetail(detailReturn)
        setDetailReturn(null)
      } else {
        setDetail(null)
      }
      return
    }
    setDetail(next)
  }

  const pushPayDetail = (next: PayDetailState) => {
    if (detail) setDetailReturn(detail)
    setDetail(next)
  }

  const blsJobOptions = useMemo(() => listAllBlsJobOptions(), [])

  const tabDataLoading =
    (query.trim() && allLoading && !allRecords) ||
    (dataset !== 'all' &&
      dataset !== 'zip' &&
      dataset !== 'sports' &&
      tabLoading === dataset &&
      !tabRecordsById[dataset]?.length)

  if (manifestError) {
    return (
      <div className="jp-shell">
        <p className="jp-empty-fallback-text">Could not load Money API data: {manifestError}</p>
      </div>
    )
  }

  if (!shellReady) {
    return (
      <div className="jp-shell">
        <header className="jp-header jp-header-top">
          <MoneyApiShellPlaceholder />
        </header>
        <div className="jp-chunk-skeleton" aria-busy="true" aria-label="Loading pay explorer" />
      </div>
    )
  }

  return (
    <div className="jp-shell">
      <header className="jp-header jp-header-top">
        <div className="jp-header-main">
          <h1 className="jp-title">Money API</h1>
          <p className="jp-lead">
            Official public money data only: DOL H-1B, BLS OEWS, NYC &amp; NY/NJ payroll, IRS ZIP income with Census ACS
            2024 housing, DFAS 2026 military base pay, NY Open Data authorities, CMS Open Payments, College Scorecard,
            NYC Campaign Finance Board, FEC totals, nonprofits (990), SEC, unions, and pro sports contracts.
          </p>
        </div>
        <ViewModeToggle mode={viewMode} onChange={setViewMode} />
      </header>

      <div
        className="jp-dataset-tabs jp-scroll-hide"
        role="tablist"
        aria-label="Pay record sources"
      >
        {DATASET_TAB_OPTIONS.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={dataset === d.id}
            className={dataset === d.id ? 'jp-dataset-tab jp-dataset-tab-active' : 'jp-dataset-tab'}
            onClick={() => {
              setDataset(d.id)
              if (d.id !== 'nyc') setNyNjSub('all')
              if (d.id !== 'job') setJobsSub('all')
              if (d.id !== 'federal') setFederalSub('all')
              if (d.id !== 'union') setUnionsSub('all')
              if (d.id !== 'sports') setSportsSub('all')
              if (d.id !== 'healthcare') setHealthcareSub('all')
              if (d.id !== 'schools') setSchoolsSub('all')
              if (d.id !== 'politics') setPoliticsSub('all')
              setPayDetail(null)
              setDetailReturn(null)
            }}
          >
            {d.label}
          </button>
        ))}
      </div>

      {viewMode === 'list' && dataset === 'nyc' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="NY / NJ source filters">
          {visibleNyNjSubs.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                effectiveNyNjSub === opt.id ? 'jp-subfilter-pill jp-subfilter-pill-active' : 'jp-subfilter-pill'
              }
              aria-pressed={effectiveNyNjSub === opt.id}
              onClick={() => {
                setNyNjSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' && dataset === 'federal' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="Federal source filters">
          {visibleFederalSubs.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                effectiveFederalSub === opt.id ? 'jp-subfilter-pill jp-subfilter-pill-active' : 'jp-subfilter-pill'
              }
              aria-pressed={effectiveFederalSub === opt.id}
              onClick={() => {
                setFederalSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' && dataset === 'union' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="Unions filters">
          {visibleUnionsSubs.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                effectiveUnionsSub === opt.id ? 'jp-subfilter-pill jp-subfilter-pill-active' : 'jp-subfilter-pill'
              }
              aria-pressed={effectiveUnionsSub === opt.id}
              onClick={() => {
                setUnionsSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' && dataset === 'sports' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="Sports filters">
          {visibleSportsSubs.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                effectiveSportsSub === opt.id ? 'jp-subfilter-pill jp-subfilter-pill-active' : 'jp-subfilter-pill'
              }
              aria-pressed={effectiveSportsSub === opt.id}
              onClick={() => {
                setSportsSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' && dataset === 'healthcare' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="Healthcare source filters">
          {visibleHealthcareSubs.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                effectiveHealthcareSub === opt.id
                  ? 'jp-subfilter-pill jp-subfilter-pill-active'
                  : 'jp-subfilter-pill'
              }
              aria-pressed={effectiveHealthcareSub === opt.id}
              onClick={() => {
                setHealthcareSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' && dataset === 'schools' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="Schools source filters">
          {visibleSchoolsSubs.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                effectiveSchoolsSub === opt.id ? 'jp-subfilter-pill jp-subfilter-pill-active' : 'jp-subfilter-pill'
              }
              aria-pressed={effectiveSchoolsSub === opt.id}
              onClick={() => {
                setSchoolsSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' && dataset === 'politics' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="Politics source filters">
          {visiblePoliticsSubs.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                effectivePoliticsSub === opt.id
                  ? 'jp-subfilter-pill jp-subfilter-pill-active'
                  : 'jp-subfilter-pill'
              }
              aria-pressed={effectivePoliticsSub === opt.id}
              onClick={() => {
                setPoliticsSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' && dataset === 'job' ? (
        <div className="jp-subfilter-row jp-scroll-hide" role="group" aria-label="Jobs filters">
          {JOBS_SUBFILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={
                jobsSub === opt.id ? 'jp-subfilter-pill jp-subfilter-pill-active' : 'jp-subfilter-pill'
              }
              aria-pressed={jobsSub === opt.id}
              onClick={() => {
                setJobsSub(opt.id)
                setPayDetail(null)
                setDetailReturn(null)
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      ) : null}

      {viewMode === 'list' ? (
        <>
          <SearchBar
            query={query}
            onQueryChange={(q) => {
              setQuery(q)
              setPayDetail(null)
              setDetailReturn(null)
            }}
            starterChips={starterChipsForDataset(dataset)}
            onStarterChip={(q) => {
              setQuery(q)
              setPayDetail(null)
              setDetailReturn(null)
            }}
          />

          <UnifiedSearchView
            index={index}
            unified={unifiedForView}
            zipSearchRecords={zipSearchRecords}
            zipSearchLoading={zipSearchLoading}
            sportsSearchRecords={sportsSearchRecords}
            sportsSearchLoading={sportsSearchLoading}
            lookups={lookups}
            query={query}
            dataset={dataset}
            nyNjSub={effectiveNyNjSub}
            jobsSub={jobsSub}
            federalSub={effectiveFederalSub}
            unionsSub={effectiveUnionsSub}
            sportsSub={effectiveSportsSub}
            healthcareSub={effectiveHealthcareSub}
            schoolsSub={effectiveSchoolsSub}
            politicsSub={effectivePoliticsSub}
            detail={detail}
            detailReturn={detailReturn}
            onDetail={setPayDetail}
            onPushDetail={pushPayDetail}
            onDataset={setDataset}
            onRequestAllRecords={() => void ensureAllRecords()}
            tabDataLoading={tabDataLoading}
            allSearchRecords={allRecords ?? homePool}
          />
        </>
      ) : null}

      {viewMode === 'map' && mapLoading ? (
        <div className="jp-chunk-skeleton jp-chunk-skeleton--map" aria-busy="true" aria-label="Loading map" />
      ) : null}

      {viewMode === 'map' && !mapLoading ? (
        <PayMapPanelLazy
          dataset={dataset}
          citiesMap={citiesMap}
          mapLayers={mapLayers}
          companyOptions={index.search.companies}
          jobOptions={index.search.jobs}
          blsJobOptions={blsJobOptions}
          nycRows={publicBundle.nyc.rows}
          nycFiscalYear={publicBundle.nyc.fiscalYear}
          onSwitchToList={() => setViewMode('list')}
          onOpenCompany={(id) => {
            setViewMode('list')
            setDataset('company')
            setPayDetail({kind: 'company', detailKey: id})
            setDetailReturn(null)
            const name = index.search.companies.find((c) => c.id === id)?.name
            if (name) setQuery(name)
          }}
          onOpenJob={(detailKey) => {
            setViewMode('list')
            setDataset('job')
            setPayDetail({kind: 'job', detailKey})
            setDetailReturn(null)
            setQuery('')
          }}
          onOpenNyc={(detailKey) => {
            setViewMode('list')
            setDataset('nyc')
            setPayDetail({kind: 'nyc', detailKey})
            setDetailReturn(null)
          }}
          onOpenNonprofit={(ein) => {
            setViewMode('list')
            setDataset('nonprofit')
            setPayDetail({kind: 'nonprofit', detailKey: ein})
            setDetailReturn(null)
          }}
          onOpenZip={(zipId) => {
            setViewMode('list')
            setDataset('zip')
            setPayDetail({kind: 'zip-income', detailKey: zipId})
            setDetailReturn(null)
            setQuery('')
          }}
        />
      ) : null}

      <footer className="jp-footer">
        <p>
          Figures from official feeds only · DOL H-1B, BLS OEWS, BEA RPP, IRS SOI, Census ACS 2024, NYC/NY/NJ Open Data,
          PANYNJ, NY authorities (ABO), DFAS military pay, CMS Open Payments, U.S. Dept. of Education College Scorecard,
          NYC Campaign Finance Board, FEC bulk summaries, NYC Comptroller prevailing wage, NY OER, OPM FedScope,
          ProPublica 990, SEC
        </p>
      </footer>
    </div>
  )
}

function MoneyApiShellPlaceholder() {
  return (
    <>
      <div className="jp-header-main">
        <h1 className="jp-title">Money API</h1>
        <p className="jp-lead jp-skeleton-line jp-skeleton-line--wide" />
      </div>
    </>
  )
}