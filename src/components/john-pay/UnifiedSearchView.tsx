'use client'

import {AgencyPanel} from '@/components/john-pay/AgencyPanel'
import {CompanyPanel} from '@/components/john-pay/CompanyPanel'
import type {PayDetailState} from '@/components/john-pay/JohnPayExplorer'
import {JobPanel} from '@/components/john-pay/JobPanel'
import {LazyPayScheduleDetail} from '@/components/john-pay/PayScheduleDetail'
import {humanizeLabel} from '@/components/john-pay/display'
import {
  FederalBahDetail,
  FederalCongressDetail,
  FederalJudgeDetail,
  FederalMilitaryBasePayDetail,
  FederalPayDetail,
  FederalUspsDetail,
  NjPrevailingWageDetail,
  NonprofitDetail,
  NycPayrollDetail,
  NyStateScheduleDetail,
  PrevailingWageDetail,
  RegionalPayrollDetail,
  SecCompanyDetail,
  SecExecPayDetail,
  SportsContractDetail,
  UnionScaleDetail,
  ZipIncomeDetail,
  CmsOpenPaymentDetail,
  HealthcareOewsDetail,
  SchoolEducatorPayDetail,
  CollegeScorecardDetail,
  NycCampaignFinanceDetail,
  FecCandidateFinanceDetail,
  FederalContractAwardDetail,
  FederalContractRecipientDetail,
  NycCityContractDetail,
} from '@/components/john-pay/PublicDatasetPanels'
import {formatUnifiedRecordDisplay} from '@/lib/john-pay/format-unified-display'
import {showUnionMembershipPill} from '@/lib/john-pay/multitab'
import {
  sourcePillKey,
  unifiedResultHeadline,
  unifiedResultMetaLine,
} from '@/lib/john-pay/unified-result-row'
import {resolveJobDetailMeta} from '@/lib/john-pay/resolve-job-detail'
import {sourceBadgeLabel} from '@/lib/john-pay/source-badge'
import {rankAgencyAliasFirst} from '@/lib/john-pay/agency-keys'
import {
  balancedHomeMix,
  DATASET_TAB_OPTIONS,
  filterRecords,
  nyNjKindsIncludeOvertime,
  sortRecords,
  type DatasetFilter,
  type FederalSubFilter,
  type JobsSubFilter,
  type NyNjSubFilter,
  type SortMode,
  type SportsSubFilter,
  type UnionsSubFilter,
  type HealthcareSubFilter,
  type SchoolsSubFilter,
  type PoliticsSubFilter,
  type ContractsSubFilter,
} from '@/lib/john-pay/unified-search-logic'
import type {
  FederalBahGradeRow,
  FederalBahMhaTable,
  FederalCongressRow,
  FederalJudgeRow,
  FederalPayRow,
  FederalUspsRow,
  IrsZipIncomeRow,
  JohnPayIndex,
  NonprofitPayRow,
  NycPayrollRow,
  NyStateSalaryScheduleRow,
  PrevailingWageRow,
  RegionalPayrollRow,
  SecCompanyMetrics,
  UnifiedSearchIndex,
  UnifiedSearchRecord,
} from '@/lib/john-pay/types'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {defaultMetroIdForSoc, listAllBlsJobOptions} from '@/lib/john-pay/bls-job-options'
import {ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import {useCallback, useMemo, useState} from 'react'

const RESULTS_PAGE_SIZE = 60

type DetailState = PayDetailState | null

import type {PublicLookups} from '@/lib/john-pay/public-lookups'

type Props = {
  index: JohnPayIndex
  unified: UnifiedSearchIndex
  zipSearchRecords: UnifiedSearchRecord[] | null
  zipSearchLoading: boolean
  sportsSearchRecords: UnifiedSearchRecord[] | null
  sportsSearchLoading: boolean
  lookups: PublicLookups
  query: string
  dataset: DatasetFilter
  nyNjSub: NyNjSubFilter
  jobsSub: JobsSubFilter
  federalSub: FederalSubFilter
  unionsSub: UnionsSubFilter
  sportsSub: SportsSubFilter
  healthcareSub: HealthcareSubFilter
  schoolsSub: SchoolsSubFilter
  politicsSub: PoliticsSubFilter
  contractsSub: ContractsSubFilter
  detail: DetailState
  detailReturn: PayDetailState | null
  onDetail: (d: DetailState) => void
  onPushDetail: (d: PayDetailState) => void
  onDataset: (dataset: DatasetFilter) => void
  onStartCompare?: (detail: PayDetailState) => void
  onRequestAllRecords?: () => void
  tabDataLoading?: boolean
  allSearchRecords?: UnifiedSearchRecord[]
  allRecordsReady?: boolean
}

export function UnifiedSearchView({
  index,
  unified,
  zipSearchRecords,
  zipSearchLoading,
  sportsSearchRecords,
  sportsSearchLoading,
  lookups,
  query,
  dataset,
  nyNjSub,
  jobsSub,
  federalSub,
  unionsSub,
  sportsSub,
  healthcareSub,
  schoolsSub,
  politicsSub,
  contractsSub,
  detail,
  detailReturn,
  onDetail,
  onPushDetail,
  onDataset,
  onStartCompare,
  onRequestAllRecords,
  tabDataLoading,
  allSearchRecords,
  allRecordsReady = false,
}: Props) {
  const [sort, setSort] = useState<SortMode>('pay')
  const [paginationByListKey, setPaginationByListKey] = useState<
    Record<string, {visibleCount: number; homeExpanded: boolean}>
  >({})

  const listResetKey = `${dataset}\0${nyNjSub}\0${jobsSub}\0${federalSub}\0${unionsSub}\0${sportsSub}\0${healthcareSub}\0${schoolsSub}\0${politicsSub}\0${contractsSub}\0${query}\0${sort}`
  const pagination = paginationByListKey[listResetKey] ?? {
    visibleCount: RESULTS_PAGE_SIZE,
    homeExpanded: false,
  }
  const {visibleCount, homeExpanded} = pagination
  const [roleFilter, setRoleFilter] = useState('')
  const [jobMetroId, setJobMetroId] = useState('nyc')
  const [compare, setCompare] = useState(false)
  const [metroB, setMetroB] = useState('austin')

  const employersById = useMemo(
    () => Object.fromEntries(index.employers.map((e) => [e.id, e])),
    [index.employers],
  )

  const blsJobOptions = useMemo(() => listAllBlsJobOptions(), [])

  const jobMeta = useMemo(() => {
    const map = new Map<string, {title: string; soc: string; filings: number}>()
    for (const j of index.search.jobs) map.set(j.key, j)
    for (const emp of index.employers) {
      for (const r of emp.roles) {
        const key = `${r.soc}::${r.title}`
        if (!map.has(key)) map.set(key, {title: r.title, soc: r.soc, filings: r.filings})
      }
    }
    return map
  }, [index])

  const sortOptions = useMemo((): {id: SortMode; label: string}[] => {
    const base: {id: SortMode; label: string}[] = [
      {id: 'pay', label: 'Highest pay'},
      {id: 'volume', label: 'Most records'},
    ]
    if (nyNjKindsIncludeOvertime(dataset)) base.push({id: 'overtime', label: 'Highest overtime'})
    if (dataset === 'company' || dataset === 'all')
      base.push({id: 'ceoRatio', label: 'CEO pay ratio'}, {id: 'revPerEmp', label: 'Rev / employee'})
    return base
  }, [dataset])

  const patchPagination = useCallback(
    (patch: Partial<{visibleCount: number; homeExpanded: boolean}>) => {
      setPaginationByListKey((prev) => {
        const current = prev[listResetKey] ?? {
          visibleCount: RESULTS_PAGE_SIZE,
          homeExpanded: false,
        }
        return {...prev, [listResetKey]: {...current, ...patch}}
      })
    },
    [listResetKey],
  )

  const tabLabel =
    DATASET_TAB_OPTIONS.find((t) => t.id === dataset)?.label ?? 'this tab'

  const {totalCount, visibleList, isCuratedHome} = useMemo(() => {
    const recordPool =
      dataset === 'zip'
        ? (zipSearchRecords ?? [])
        : dataset === 'sports'
          ? (sportsSearchRecords ?? [])
          : unified.records
    const filtered = filterRecords(recordPool, dataset, query, {
      nyNjSub,
      jobsSub,
      federalSub,
      unionsSub,
      sportsSub,
      healthcareSub,
      schoolsSub,
      politicsSub,
      contractsSub,
    })
    const sorted = sortRecords(filtered, sort)
    const ranked = query.trim() ? rankAgencyAliasFirst(sorted, query) : sorted
    const total = ranked.length
    const curated =
      !query.trim() && dataset === 'all' && !homeExpanded && !allRecordsReady
    if (curated) {
      const mix = balancedHomeMix(ranked, 7)
      return {totalCount: total, visibleList: mix, isCuratedHome: true}
    }
    return {
      totalCount: total,
      visibleList: ranked.slice(0, visibleCount),
      isCuratedHome: false,
    }
  }, [
    unified.records,
    zipSearchRecords,
    sportsSearchRecords,
    dataset,
    nyNjSub,
    jobsSub,
    federalSub,
    unionsSub,
    sportsSub,
    healthcareSub,
    schoolsSub,
    politicsSub,
    contractsSub,
    query,
    sort,
    visibleCount,
    homeExpanded,
    allRecordsReady,
  ])

  const allTabMatchCount = useMemo(() => {
    if (!query.trim() || dataset === 'all' || totalCount > 0) return 0
    const pool = allSearchRecords ?? unified.records
    return filterRecords(pool, 'all', query, {
      nyNjSub,
      jobsSub,
      federalSub,
      unionsSub,
      sportsSub,
      healthcareSub,
      schoolsSub,
      politicsSub,
      contractsSub,
    }).length
  }, [
    allSearchRecords,
    unified.records,
    dataset,
    nyNjSub,
    jobsSub,
    federalSub,
    unionsSub,
    sportsSub,
    healthcareSub,
    schoolsSub,
    politicsSub,
    contractsSub,
    query,
    totalCount,
  ])

  const showMoreResults = useCallback(() => {
    if (isCuratedHome) {
      onRequestAllRecords?.()
      patchPagination({homeExpanded: true})
    } else patchPagination({visibleCount: visibleCount + RESULTS_PAGE_SIZE})
  }, [isCuratedHome, onRequestAllRecords, patchPagination, visibleCount])

  const hasMoreToShow = visibleList.length < totalCount

  const openRecord = useCallback(
    (r: UnifiedSearchRecord) => {
      onDetail({kind: r.kind, detailKey: r.detailKey})
      setRoleFilter('')
      setCompare(false)
      if (r.kind === 'job') {
        const meta = resolveJobDetailMeta(r.detailKey, jobMeta)
        if (meta) setJobMetroId(defaultMetroIdForSoc(meta.soc))
      }
    },
    [onDetail, jobMeta],
  )

  const backFromDetail = useCallback(() => {
    if (detail?.kind === 'company' && detail.companyRoleKey && !detailReturn) {
      onDetail({kind: 'company', detailKey: detail.detailKey})
      setRoleFilter('')
      return
    }
    onDetail(null)
    setRoleFilter('')
    setCompare(false)
  }, [detail, detailReturn, onDetail])

  const backLabel = useMemo(() => {
    if (!detailReturn) return '← Back to Search'
    if (detailReturn.kind === 'company') {
      const co = employersById[detailReturn.detailKey]
      const name = co ? humanizeLabel(co.name) : 'company'
      return `← Back to ${name}`
    }
    return '← Back to Search'
  }, [detailReturn, employersById])

  if (detail) {
    return (
      <>
        <div className="jp-detail-nav">
          <button type="button" className="jp-back" onClick={backFromDetail}>
            {backLabel}
          </button>
          {onStartCompare ? (
            <button
              type="button"
              className="jp-detail-compare-link"
              onClick={() => onStartCompare(detail)}
            >
              Compare
            </button>
          ) : null}
        </div>
        <DetailBody
          detail={detail}
          index={index}
          employersById={employersById}
          jobMeta={jobMeta}
          lookups={lookups}
          roleFilter={roleFilter}
          onRoleFilter={setRoleFilter}
          metroId={jobMetroId}
          onMetro={setJobMetroId}
          compare={compare}
          onCompare={setCompare}
          metroB={metroB}
          onMetroB={setMetroB}
          blsJobOptions={blsJobOptions}
          onDetail={onDetail}
          onPushDetail={onPushDetail}
          onJobDetailKey={(detailKey) => {
            onPushDetail({kind: 'job', detailKey})
            const meta = resolveJobDetailMeta(detailKey, jobMeta)
            if (meta) setJobMetroId(defaultMetroIdForSoc(meta.soc))
          }}
        />
      </>
    )
  }

  const countCore =
    totalCount === 1 ? '1 result' : `${totalCount.toLocaleString('en-US')} results`
  const resultLabel =
    visibleList.length < totalCount
      ? `Showing ${visibleList.length.toLocaleString('en-US')} of ${countCore}`
      : countCore

  return (
    <>
      <div className="jp-results-head">
        <p className="jp-results-count">{resultLabel}</p>
        <div className="jp-results-sort">
          <label className="jp-sr-only" htmlFor="jp-sort-select">
            Sort results
          </label>
          <select
            id="jp-sort-select"
            className="jp-select jp-select-compact jp-sort-select"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            aria-label="Sort results"
          >
            {sortOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ul
        key={listResetKey}
        className="jp-result-list jp-result-surface"
        aria-label="Search results"
      >
        {visibleList.length === 0 ? (
          <li className="jp-result-item jp-result-item--empty">
            {tabDataLoading ? (
              <div className="jp-chunk-skeleton jp-chunk-skeleton--list" aria-hidden />
            ) : dataset === 'zip' && zipSearchLoading ? (
              <p className="jp-empty-fallback-text">Loading IRS ZIP income data…</p>
            ) : dataset === 'sports' && sportsSearchLoading ? (
              <p className="jp-empty-fallback-text">Loading pro sports contract data…</p>
            ) : allTabMatchCount > 0 ? (
              <div className="jp-empty-fallback">
                <p className="jp-empty-fallback-text">
                  No matches in {tabLabel} — found{' '}
                  {allTabMatchCount.toLocaleString('en-US')}{' '}
                  {allTabMatchCount === 1 ? 'result' : 'results'} in All
                </p>
                <button
                  type="button"
                  className="jp-empty-fallback-btn"
                  onClick={() => onDataset('all')}
                >
                  Show all {allTabMatchCount.toLocaleString('en-US')}{' '}
                  {allTabMatchCount === 1 ? 'result' : 'results'}
                </button>
              </div>
            ) : (
              <p className="jp-empty-fallback-text">No results for this search.</p>
            )}
          </li>
        ) : null}
        {visibleList.map((r) => {
          const rowDisplay = formatUnifiedRecordDisplay(r)
          const badge = sourceBadgeLabel(r)
          const headline = unifiedResultHeadline(r)
          const metaLine = unifiedResultMetaLine(r)
          const pillKey = sourcePillKey(r)
          return (
            <li key={r.id} className="jp-result-item">
              <button type="button" className="jp-result-row" onClick={() => openRecord(r)}>
                <span className="jp-result-left">
                  <span className="jp-result-title-row">
                    <span className="jp-result-title">{rowDisplay.title}</span>
                    <span className={`jp-source-pill jp-source-pill--${pillKey}`}>{badge}</span>
                    {showUnionMembershipPill(r, dataset) ? (
                      <span className="jp-union-tag-pill">Union</span>
                    ) : null}
                  </span>
                  {metaLine ? <span className="jp-result-meta-line">{metaLine}</span> : null}
                </span>
                <span className="jp-result-right">
                  <span className="jp-result-figure">
                    <span className="jp-result-pay">{headline.value}</span>
                    {headline.caption ? (
                      <span className="jp-result-pay-caption">{headline.caption}</span>
                    ) : null}
                  </span>
                  <span className="jp-result-chevron" aria-hidden>
                    ›
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {hasMoreToShow ? (
        <div className="jp-results-more">
          <button type="button" className="jp-results-more-btn" onClick={showMoreResults}>
            Show more
          </button>
        </div>
      ) : null}

    </>
  )
}

function DetailBody({
  detail,
  index,
  employersById,
  jobMeta,
  lookups,
  roleFilter,
  onRoleFilter,
  metroId,
  onMetro,
  compare,
  onCompare,
  metroB,
  onMetroB,
  blsJobOptions,
  onDetail,
  onPushDetail,
  onJobDetailKey,
}: {
  detail: NonNullable<DetailState>
  index: JohnPayIndex
  employersById: Record<string, (typeof index.employers)[number]>
  jobMeta: Map<string, {title: string; soc: string; filings: number}>
  lookups: PublicLookups
  roleFilter: string
  onRoleFilter: (s: string) => void
  metroId: string
  onMetro: (id: string) => void
  compare: boolean
  onCompare: (v: boolean) => void
  metroB: string
  onMetroB: (id: string) => void
  blsJobOptions: {key: string; title: string}[]
  onDetail: (d: DetailState) => void
  onPushDetail: (d: PayDetailState) => void
  onJobDetailKey: (detailKey: string) => void
}) {
  const metroLabel = (id: string) => JOHN_PAY_METROS.find((m) => m.id === id)?.label ?? id

  if (detail.kind === 'company') {
    const company = employersById[detail.detailKey] ?? null
    const roles = company
      ? company.roles.filter(
          (r) => !roleFilter.trim() || r.title.toLowerCase().includes(roleFilter.trim().toLowerCase()),
        )
      : []
    return (
      <CompanyPanel
        key={`${detail.detailKey}:${detail.companyRoleKey ?? ''}`}
        company={company}
        employers={index.employers}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        roles={roles}
        companyRoleKey={detail.companyRoleKey ?? null}
        onCompanyRoleKey={(key) =>
          onDetail({
            kind: 'company',
            detailKey: detail.detailKey,
            companyRoleKey: key ?? undefined,
          })
        }
        onOpenBlsFromRole={(jobDetailKey) => {
          onPushDetail({kind: 'job', detailKey: jobDetailKey})
          const meta = resolveJobDetailMeta(jobDetailKey, jobMeta)
          if (meta) onMetro(defaultMetroIdForSoc(meta.soc))
        }}
      />
    )
  }

  if (detail.kind === 'job') {
    const meta = resolveJobDetailMeta(detail.detailKey, jobMeta)
    if (!meta) {
      return <p className="jp-muted jp-panel">Job details are unavailable for this listing.</p>
    }
    const ladderA = ladderFromSnapshot(meta.soc, metroId)
    const ladderB = compare ? ladderFromSnapshot(meta.soc, metroB) : null
    return (
      <JobPanel
        job={meta}
        jobKey={detail.detailKey}
        jobOptions={blsJobOptions}
        onJobKey={(key) => {
          onJobDetailKey(key)
          const next = resolveJobDetailMeta(key, jobMeta)
          if (next) onMetro(defaultMetroIdForSoc(next.soc))
        }}
        metroId={metroId}
        onMetro={onMetro}
        compare={compare}
        onCompare={onCompare}
        metroB={metroB}
        onMetroB={onMetroB}
        ladderA={ladderA}
        ladderB={ladderB}
        metroLabel={metroLabel}
      />
    )
  }

  if (detail.kind === 'nyc-agency') {
    const rows = lookups.nycByAgency.get(detail.detailKey) ?? []
    if (!rows.length) return <p className="jp-muted">Agency not found.</p>
    return (
      <AgencyPanel
        key={detail.detailKey}
        variant="nyc"
        agencyKey={detail.detailKey}
        rows={rows}
        fiscalYear={lookups.nycMeta.fiscalYear}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        onOpenNycRole={(detailKey) => onDetail({kind: 'nyc', detailKey})}
      />
    )
  }

  if (detail.kind === 'federal-agency') {
    const rows = lookups.federalByAgency.get(detail.detailKey) ?? []
    if (!rows.length) return <p className="jp-muted">Agency not found.</p>
    return (
      <AgencyPanel
        key={detail.detailKey}
        variant="federal"
        agencyKey={detail.detailKey}
        rows={rows}
        sourceLabel={lookups.federalSource}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        onOpenFederalRole={(detailKey) => onDetail({kind: 'federal', detailKey})}
      />
    )
  }

  if (detail.kind === 'nyc') {
    const row = lookups.nycRows.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Payroll row not found.</p>
    return (
      <NycPayrollDetail
        row={row}
        fiscalYear={lookups.nycMeta.fiscalYear}
        sourceUrl={lookups.nycMeta.sourceUrl}
      />
    )
  }

  if (detail.kind === 'mta-agency') {
    const rows = lookups.mtaByAgency.get(detail.detailKey) ?? []
    if (!rows.length) return <p className="jp-muted">Agency not found.</p>
    return (
      <AgencyPanel
        key={detail.detailKey}
        variant="payroll"
        agencyKey={detail.detailKey}
        rows={rows}
        sourceLine={`MTA payroll · calendar year ${lookups.mtaMeta.balanceYear} (NY Open Data)`}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        onOpenPayrollRole={(detailKey) => onDetail({kind: 'mta', detailKey})}
        variantKind="mta"
      />
    )
  }

  if (detail.kind === 'mta') {
    const row = lookups.mtaRows.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Payroll row not found.</p>
    return (
      <RegionalPayrollDetail
        row={row}
        sourceLine={`MTA payroll · ${lookups.mtaMeta.balanceYear} · NY Open Data`}
      />
    )
  }

  if (detail.kind === 'panynj-agency') {
    const rows = lookups.panynjByAgency.get(detail.detailKey) ?? []
    if (!rows.length) return <p className="jp-muted">Agency not found.</p>
    return (
      <AgencyPanel
        key={detail.detailKey}
        variant="payroll"
        agencyKey={detail.detailKey}
        rows={rows}
        sourceLine={`Port Authority of NY & NJ · ${lookups.panynjMeta.calendarYear} YTD (Q4 official XLSX)`}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        onOpenPayrollRole={(detailKey) => onDetail({kind: 'panynj', detailKey})}
        variantKind="panynj"
      />
    )
  }

  if (detail.kind === 'panynj') {
    const row = lookups.panynjRows.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Payroll row not found.</p>
    return (
      <RegionalPayrollDetail
        row={row}
        sourceLine={`Port Authority official payroll · ${lookups.panynjMeta.calendarYear} YTD`}
      />
    )
  }

  if (detail.kind === 'nj-agency') {
    const rows = lookups.njByAgency.get(detail.detailKey) ?? []
    if (!rows.length) return <p className="jp-muted">Agency not found.</p>
    return (
      <AgencyPanel
        key={detail.detailKey}
        variant="payroll"
        agencyKey={detail.detailKey}
        rows={rows}
        sourceLine={`NJ Open Data · state ${lookups.njMeta.stateYear} YTD · authorities ${lookups.njMeta.authorityYear} Q2`}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        onOpenPayrollRole={(detailKey) => onDetail({kind: 'nj', detailKey})}
        variantKind="nj"
      />
    )
  }

  if (detail.kind === 'nj') {
    const row = lookups.njRows.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Payroll row not found.</p>
    return (
      <RegionalPayrollDetail
        row={row}
        njTitle
        sourceLine={`NJ official public payroll · state agencies & authorities`}
      />
    )
  }

  if (detail.kind === 'prevailing-wage') {
    const row = lookups.prevailingById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Prevailing wage row not found.</p>
    return <PrevailingWageDetail row={row} sourceUrl={lookups.prevailingSource} />
  }

  if (detail.kind === 'ny-state-schedule') {
    const schedule = lookups.payScheduleById.get(detail.detailKey)
    if (schedule) return <LazyPayScheduleDetail stub={schedule} />
    const row = lookups.nyStateById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Salary schedule not found.</p>
    return <NyStateScheduleDetail row={row} />
  }

  if (detail.kind === 'ny-authorities-agency') {
    const rows = lookups.nyAuthByAgency.get(detail.detailKey) ?? []
    if (!rows.length) return <p className="jp-muted">Authority not found.</p>
    return (
      <AgencyPanel
        key={detail.detailKey}
        variant="payroll"
        agencyKey={detail.detailKey}
        rows={rows}
        sourceLine={`NY State public authorities · FY ending ${lookups.nyAuthMeta.fiscalYearEnd.slice(0, 10)} (NY Open Data)`}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        onOpenPayrollRole={(detailKey) => onDetail({kind: 'ny-authorities', detailKey})}
        variantKind="mta"
      />
    )
  }

  if (detail.kind === 'ny-authorities') {
    const row = lookups.nyAuthRows.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Authority payroll row not found.</p>
    return (
      <RegionalPayrollDetail
        row={row}
        sourceLine={`NY public authority salaries · FY ${lookups.nyAuthMeta.fiscalYearEnd.slice(0, 4)}`}
      />
    )
  }

  if (detail.kind === 'federal') {
    const row = lookups.federalByKey.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Federal row not found.</p>
    return <FederalPayDetail row={row} sourceLabel={lookups.federalSource} />
  }

  if (detail.kind === 'nonprofit') {
    const row = lookups.nonprofitByEin.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Nonprofit record not found.</p>
    return <NonprofitDetail row={row} sourceApi={lookups.nonprofitApi} />
  }

  if (detail.kind === 'sec-company') {
    const metrics = lookups.secByEmployerId.get(detail.detailKey)
    if (!metrics) return <p className="jp-muted">SEC metrics not found.</p>
    return <SecCompanyDetail metrics={metrics} />
  }

  if (detail.kind === 'sec-exec') {
    const row = lookups.secExecById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Executive pay record not found.</p>
    return <SecExecPayDetail row={row} />
  }

  if (detail.kind === 'union-scale') {
    const schedule = lookups.payScheduleById.get(detail.detailKey)
    if (schedule) return <LazyPayScheduleDetail stub={schedule} />
    const row = lookups.unionScaleById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Union scale not found.</p>
    return <UnionScaleDetail row={row} />
  }

  if (detail.kind === 'nj-prevailing-wage') {
    const row = lookups.njPrevailingById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">NJ prevailing wage row not found.</p>
    return <NjPrevailingWageDetail row={row} sourceUrl={lookups.njPrevailingSource} />
  }

  if (detail.kind === 'sports-contract') {
    const row = lookups.sportsById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Sports contract not found.</p>
    return <SportsContractDetail row={row} />
  }

  if (detail.kind === 'federal-congress') {
    const row = lookups.congressById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Congress record not found.</p>
    return <FederalCongressDetail row={row} />
  }

  if (detail.kind === 'federal-judge') {
    const row = lookups.judgesById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Judge record not found.</p>
    return <FederalJudgeDetail row={row} />
  }

  if (detail.kind === 'federal-usps') {
    const schedule = lookups.payScheduleById.get(detail.detailKey)
    if (schedule) return <LazyPayScheduleDetail stub={schedule} />
    const row = lookups.uspsById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">USPS record not found.</p>
    return <FederalUspsDetail row={row} />
  }

  if (detail.kind === 'federal-gs-schedule') {
    const schedule = lookups.payScheduleById.get(detail.detailKey)
    if (!schedule) return <p className="jp-muted">GS schedule not found.</p>
    return <LazyPayScheduleDetail stub={schedule} />
  }

  if (detail.kind === 'federal-bah') {
    const mha = lookups.bahMhaById.get(detail.detailKey) ?? null
    const grade = lookups.bahGradeById.get(detail.detailKey) ?? null
    if (!mha && !grade) return <p className="jp-muted">BAH record not found.</p>
    return (
      <FederalBahDetail
        mhaTable={mha}
        gradeRow={grade}
        militaryBaseByGrade={lookups.militaryBaseMidByGrade}
      />
    )
  }

  if (detail.kind === 'federal-military-base-pay') {
    const schedule = lookups.payScheduleById.get(detail.detailKey)
    if (schedule) return <LazyPayScheduleDetail stub={schedule} />
    const row = lookups.militaryBaseById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Military base pay row not found.</p>
    const bahCompanion = (() => {
      const table =
        lookups.bahMhaById.get('bah-ny219') ??
        lookups.bahMhaTables.find((t) => t.mha === 'NY219')
      if (!table) return null
      const monthly = table.withDependents[row.grade]
      if (!monthly) return null
      return {monthly, label: table.label}
    })()
    return <FederalMilitaryBasePayDetail row={row} bahCompanion={bahCompanion} />
  }

  if (detail.kind === 'zip-income') {
    const row = lookups.zipById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">ZIP income record not found.</p>
    return (
      <ZipIncomeDetail
        row={row}
        sourceUrl={lookups.irsZipSource}
        publicPath={lookups.irsZipPublicPath}
      />
    )
  }

  if (detail.kind === 'cms-open-payment') {
    const row = lookups.cmsOpenById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Open Payments record not found.</p>
    return <CmsOpenPaymentDetail row={row} />
  }

  if (detail.kind === 'healthcare-bls') {
    const row = lookups.healthcareOewsById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Healthcare wage record not found.</p>
    return <HealthcareOewsDetail row={row} />
  }

  if (detail.kind === 'school-educator') {
    const schedule = lookups.payScheduleById.get(detail.detailKey)
    if (schedule) return <LazyPayScheduleDetail stub={schedule} />
    const row = lookups.schoolEducatorById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Educator pay record not found.</p>
    return <SchoolEducatorPayDetail row={row} />
  }

  if (detail.kind === 'college-scorecard') {
    const row = lookups.collegeScorecardById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">College Scorecard record not found.</p>
    return <CollegeScorecardDetail row={row} />
  }

  if (detail.kind === 'nyc-campaign') {
    const row = lookups.nycCampaignById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">NYC campaign record not found.</p>
    return <NycCampaignFinanceDetail row={row} />
  }

  if (detail.kind === 'fec-candidate') {
    const row = lookups.fecById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">FEC candidate record not found.</p>
    return <FecCandidateFinanceDetail row={row} />
  }

  if (detail.kind === 'federal-contract-award') {
    const row = lookups.federalContractAwardById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Federal contract award not found.</p>
    return <FederalContractAwardDetail row={row} />
  }

  if (detail.kind === 'federal-contract-recipient') {
    const row = lookups.federalContractRecipientById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Federal contractor record not found.</p>
    return <FederalContractRecipientDetail row={row} />
  }

  if (detail.kind === 'nyc-city-contract') {
    const row = lookups.nycCityContractById.get(detail.detailKey)
    if (!row) return <p className="jp-muted">NYC contract not found.</p>
    return <NycCityContractDetail row={row} />
  }

  return null
}