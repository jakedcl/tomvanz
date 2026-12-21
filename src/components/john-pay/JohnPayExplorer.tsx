'use client'

import {PayMapPanelLazy} from '@/components/john-pay/PayMapLazy'
import {SearchBar} from '@/components/john-pay/SearchBar'
import {UnifiedSearchView} from '@/components/john-pay/UnifiedSearchView'
import {ViewModeToggle} from '@/components/john-pay/ViewModeToggle'
import {federalAgencyGroupKey} from '@/lib/john-pay/agency-keys'
import {payrollDetailKey} from '@/lib/john-pay/payroll-detail-key'
import {starterChipsForDataset} from '@/lib/john-pay/starter-chips'
import {
  DATASET_TAB_OPTIONS,
  JOBS_SUBFILTER_OPTIONS,
  sportsContractSearchRecords,
  visibleFederalSubFilters,
  visibleNyNjSubFilters,
  visibleSportsSubFilters,
  visibleUnionsSubFilters,
  zipIncomeSearchRecords,
  type DatasetFilter,
  type FederalSubFilter,
  type JobsSubFilter,
  type NyNjSubFilter,
  type SportsSubFilter,
  type UnionsSubFilter,
} from '@/lib/john-pay/unified-search-logic'
import {listAllBlsJobOptions} from '@/lib/john-pay/bls-job-options'
import type {
  FederalBahGradeRow,
  FederalBahMhaTable,
  FederalCongressRow,
  FederalJudgeRow,
  FederalMilitaryBasePayRow,
  FederalPayRow,
  FederalUspsRow,
  IrsZipIncomeIndex,
  IrsZipIncomeRow,
  JohnPayIndex,
  JohnPayMapLayers,
  NonprofitPayRow,
  NycPayrollRow,
  NyStateSalaryScheduleRow,
  PayCitiesMap,
  PrevailingWageRow,
  RegionalPayrollRow,
  SecCompanyMetrics,
  SecExecPayRow,
  SportsContractRow,
  SportsContractsBundle,
  UnionScaleRow,
  UnifiedSearchIndex,
  UnifiedSearchKind,
  UnifiedSearchRecord,
} from '@/lib/john-pay/types'
import {useEffect, useMemo, useState} from 'react'

type ViewMode = 'list' | 'map'

export type PayDetailState = {
  kind: UnifiedSearchKind
  detailKey: string
  companyRoleKey?: string
}
type DetailState = PayDetailState | null

export type JohnPayPublicBundle = {
  unified: UnifiedSearchIndex
  nyc: {fiscalYear: number; sourceUrl: string; rows: NycPayrollRow[]}
  mta: {balanceYear: number; sourceUrl: string; rows: RegionalPayrollRow[]}
  panynj: {calendarYear: number; sourceUrl: string; rows: RegionalPayrollRow[]}
  nj: {
    stateYear: string
    authorityYear: string
    sources: {state: string; authorities: string}
    rows: RegionalPayrollRow[]
  }
  nyAuthorities: {fiscalYearEnd: string; sourceUrl: string; rows: RegionalPayrollRow[]}
  prevailing: {sourceUrl: string; rows: PrevailingWageRow[]}
  nyState: {fiscalYears: string; rows: NyStateSalaryScheduleRow[]}
  federal: {sourceLabel: string; rows: FederalPayRow[]}
  nonprofit: {sourceApi: string; rows: NonprofitPayRow[]}
  secMetrics: {companies: SecCompanyMetrics[]}
  secExec: {sourceUrl: string; rows: SecExecPayRow[]}
  unionScales: {rows: UnionScaleRow[]}
  njPrevailing: {sourceUrl: string; rows: PrevailingWageRow[]}
  sports: SportsContractsBundle
  federalBatch2: {
    congress: FederalCongressRow[]
    houseStaff: FederalCongressRow[]
    judges: FederalJudgeRow[]
    usps: FederalUspsRow[]
    bah: {mhaTables: FederalBahMhaTable[]; gradeRows: FederalBahGradeRow[]}
    militaryBasePay?: {rows: FederalMilitaryBasePayRow[]; sourceUrl: string; sourceLabel: string}
  }
  irsZip: IrsZipIncomeIndex
}

type Props = {
  index: JohnPayIndex
  citiesMap: PayCitiesMap
  mapLayers: JohnPayMapLayers
  publicBundle: JohnPayPublicBundle
}

export function JohnPayExplorer({index, citiesMap, mapLayers, publicBundle}: Props) {
  const [query, setQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [dataset, setDataset] = useState<DatasetFilter>('all')
  const [nyNjSub, setNyNjSub] = useState<NyNjSubFilter>('all')
  const [jobsSub, setJobsSub] = useState<JobsSubFilter>('all')
  const [federalSub, setFederalSub] = useState<FederalSubFilter>('all')
  const [unionsSub, setUnionsSub] = useState<UnionsSubFilter>('all')
  const [sportsSub, setSportsSub] = useState<SportsSubFilter>('all')
  const [detail, setDetail] = useState<DetailState>(null)
  const [detailReturn, setDetailReturn] = useState<PayDetailState | null>(null)
  const [zipSlimRows, setZipSlimRows] = useState<IrsZipIncomeRow[] | null>(null)
  const [sportsSlimRows, setSportsSlimRows] = useState<SportsContractRow[] | null>(null)

  const needsZipSlim =
    dataset === 'zip' ||
    detail?.kind === 'zip-income' ||
    (viewMode === 'map' && Boolean(mapLayers.irsZip?.points?.length))

  useEffect(() => {
    if (!needsZipSlim || zipSlimRows) return
    let cancelled = false
    fetch(publicBundle.irsZip.slimPublicPath)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status))
        return res.json() as Promise<{rows: IrsZipIncomeRow[]}>
      })
      .then((data) => {
        if (!cancelled) setZipSlimRows(data.rows)
      })
      .catch(() => {
        if (!cancelled) setZipSlimRows([])
      })
    return () => {
      cancelled = true
    }
  }, [needsZipSlim, publicBundle.irsZip.slimPublicPath, zipSlimRows])

  const zipSearchLoading = needsZipSlim && zipSlimRows === null

  const zipSearchRecords = useMemo((): UnifiedSearchRecord[] | null => {
    if (!zipSlimRows) return null
    return zipIncomeSearchRecords(zipSlimRows, publicBundle.irsZip.taxYear)
  }, [zipSlimRows, publicBundle.irsZip.taxYear])

  const needsSportsSlim = dataset === 'sports' || detail?.kind === 'sports-contract'

  useEffect(() => {
    if (!needsSportsSlim || sportsSlimRows) return
    let cancelled = false
    fetch(publicBundle.sports.slimPublicPath)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status))
        return res.json() as Promise<{rows: SportsContractRow[]}>
      })
      .then((data) => {
        if (!cancelled) setSportsSlimRows(data.rows)
      })
      .catch(() => {
        if (!cancelled) setSportsSlimRows([])
      })
    return () => {
      cancelled = true
    }
  }, [needsSportsSlim, publicBundle.sports.slimPublicPath, sportsSlimRows])

  const sportsSearchLoading = needsSportsSlim && sportsSlimRows === null

  const sportsSearchRecords = useMemo((): UnifiedSearchRecord[] | null => {
    if (!sportsSlimRows) return null
    return sportsContractSearchRecords(sportsSlimRows)
  }, [sportsSlimRows])

  const visibleUnionsSubs = useMemo(
    () => visibleUnionsSubFilters(publicBundle.unified.records, query),
    [publicBundle.unified.records, query],
  )

  const visibleSportsSubs = useMemo(
    () => visibleSportsSubFilters(publicBundle.unified.records, sportsSearchRecords, query),
    [publicBundle.unified.records, sportsSearchRecords, query],
  )

  const visibleNyNjSubs = useMemo(
    () => visibleNyNjSubFilters(publicBundle.unified.records, query),
    [publicBundle.unified.records, query],
  )

  const visibleFederalSubs = useMemo(
    () => visibleFederalSubFilters(publicBundle.unified.records, query),
    [publicBundle.unified.records, query],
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

  const lookups = useMemo(() => {
    const nycRows = new Map<string, NycPayrollRow>()
    const nycByAgency = new Map<string, NycPayrollRow[]>()
    for (const row of publicBundle.nyc.rows) {
      nycRows.set(`${row.agency}::${row.title}`, row)
      const list = nycByAgency.get(row.agency) ?? []
      list.push(row)
      nycByAgency.set(row.agency, list)
    }
    const federalByKey = new Map(publicBundle.federal.rows.map((r) => [r.key, r]))
    const federalByAgency = new Map<string, FederalPayRow[]>()
    for (const row of publicBundle.federal.rows) {
      const key = federalAgencyGroupKey(row)
      const list = federalByAgency.get(key) ?? []
      list.push(row)
      federalByAgency.set(key, list)
    }
    const nonprofitByEin = new Map(publicBundle.nonprofit.rows.map((r) => [String(r.ein), r]))
    const secByEmployerId = new Map(publicBundle.secMetrics.companies.map((c) => [c.employerId, c]))

    const payrollMaps = (rows: RegionalPayrollRow[]) => {
      const byKey = new Map<string, RegionalPayrollRow>()
      const byAgency = new Map<string, RegionalPayrollRow[]>()
      for (const row of rows) {
        byKey.set(payrollDetailKey(row), row)
        const list = byAgency.get(row.agency) ?? []
        list.push(row)
        byAgency.set(row.agency, list)
      }
      return {byKey, byAgency}
    }
    const mta = payrollMaps(publicBundle.mta.rows)
    const panynj = payrollMaps(publicBundle.panynj.rows)
    const nj = payrollMaps(publicBundle.nj.rows)
    const nyAuth = payrollMaps(publicBundle.nyAuthorities.rows)
    const prevailingById = new Map(publicBundle.prevailing.rows.map((r) => [r.id, r]))
    const nyStateById = new Map(publicBundle.nyState.rows.map((r) => [r.id, r]))
    const congressById = new Map(
      [...publicBundle.federalBatch2.congress, ...publicBundle.federalBatch2.houseStaff].map(
        (r) => [r.id, r],
      ),
    )
    const judgesById = new Map(publicBundle.federalBatch2.judges.map((r) => [r.id, r]))
    const uspsById = new Map(publicBundle.federalBatch2.usps.map((r) => [r.id, r]))
    const bahMhaById = new Map(publicBundle.federalBatch2.bah.mhaTables.map((r) => [r.id, r]))
    const bahGradeById = new Map(publicBundle.federalBatch2.bah.gradeRows.map((r) => [r.id, r]))
    const militaryBaseById = new Map(
      (publicBundle.federalBatch2.militaryBasePay?.rows ?? []).map((r) => [r.id, r]),
    )
    const militaryBaseMidByGrade = Object.fromEntries(
      (publicBundle.federalBatch2.militaryBasePay?.rows ?? []).map((r) => [r.grade, r.payMidAnnual]),
    )
    const bahMhaTables = publicBundle.federalBatch2.bah.mhaTables
    const zipById = new Map<string, IrsZipIncomeRow>(
      (zipSlimRows ?? []).map((r) => [r.id, r]),
    )
    const secExecById = new Map(publicBundle.secExec.rows.map((r) => [r.id, r]))
    const unionScaleById = new Map(publicBundle.unionScales.rows.map((r) => [r.id, r]))
    const njPrevailingById = new Map(publicBundle.njPrevailing.rows.map((r) => [r.id, r]))
    const sportsById = new Map(
      (sportsSlimRows ?? publicBundle.sports.rows).map((r) => [r.id, r]),
    )

    return {
      nycRows,
      nycByAgency,
      nycMeta: {
        fiscalYear: publicBundle.nyc.fiscalYear,
        sourceUrl: publicBundle.nyc.sourceUrl,
      },
      mtaRows: mta.byKey,
      mtaByAgency: mta.byAgency,
      mtaMeta: publicBundle.mta,
      panynjRows: panynj.byKey,
      panynjByAgency: panynj.byAgency,
      panynjMeta: publicBundle.panynj,
      njRows: nj.byKey,
      njByAgency: nj.byAgency,
      njMeta: publicBundle.nj,
      nyAuthRows: nyAuth.byKey,
      nyAuthByAgency: nyAuth.byAgency,
      nyAuthMeta: publicBundle.nyAuthorities,
      prevailingById,
      prevailingSource: publicBundle.prevailing.sourceUrl,
      nyStateById,
      nyStateMeta: publicBundle.nyState,
      federalByKey,
      federalByAgency,
      federalSource: publicBundle.federal.sourceLabel,
      nonprofitByEin,
      nonprofitApi: publicBundle.nonprofit.sourceApi,
      secByEmployerId,
      congressById,
      judgesById,
      uspsById,
      bahMhaById,
      bahGradeById,
      militaryBaseById,
      militaryBaseMidByGrade,
      bahMhaTables,
      zipById,
      irsZipSource: publicBundle.irsZip.sourceUrl,
      irsZipPublicPath: publicBundle.irsZip.publicPath,
      secExecById,
      unionScaleById,
      njPrevailingById,
      njPrevailingSource: publicBundle.njPrevailing.sourceUrl,
      sportsById,
    }
  }, [publicBundle, sportsSlimRows, zipSlimRows])

  const blsJobOptions = useMemo(() => listAllBlsJobOptions(), [])

  return (
    <div className="jp-shell">
      <header className="jp-header jp-header-top">
        <div className="jp-header-main">
          <h1 className="jp-title">Money API</h1>
          <p className="jp-lead">
            Public pay only from official sources: H-1B (DOL), BLS jobs, NYC &amp; MTA payroll, Port Authority, NJ
            state pay, NYC prevailing wages, NY State salary scales, federal agencies (OPM), nonprofits (990), and SEC.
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
            unified={publicBundle.unified}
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
            detail={detail}
            detailReturn={detailReturn}
            onDetail={setPayDetail}
            onPushDetail={pushPayDetail}
            onDataset={setDataset}
          />
        </>
      ) : null}

      {viewMode === 'map' ? (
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
          Figures from official feeds only · DOL, BLS, BEA, NYC/NY Open Data, PANYNJ, NJ Open Data, NYC Comptroller,
          NY OER, OPM FedScope, ProPublica 990, SEC
        </p>
      </footer>
    </div>
  )
}