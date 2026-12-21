'use client'

import {AgencyPanel} from '@/components/john-pay/AgencyPanel'
import {CompanyPanel} from '@/components/john-pay/CompanyPanel'
import {JobPanel} from '@/components/john-pay/JobPanel'
import {
  FederalPayDetail,
  NonprofitDetail,
  NycPayrollDetail,
  SecCompanyDetail,
} from '@/components/john-pay/PublicDatasetPanels'
import {formatUnifiedRecordDisplay} from '@/lib/john-pay/format-unified-display'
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
  filterRecords,
  sortRecords,
  type DatasetFilter,
  type SortMode,
} from '@/lib/john-pay/unified-search-logic'
import type {
  FederalPayRow,
  JohnPayIndex,
  NonprofitPayRow,
  NycPayrollRow,
  SecCompanyMetrics,
  UnifiedSearchIndex,
  UnifiedSearchKind,
  UnifiedSearchRecord,
} from '@/lib/john-pay/types'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {defaultMetroIdForSoc, listAllBlsJobOptions} from '@/lib/john-pay/bls-job-options'
import {ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import {useCallback, useMemo, useState} from 'react'

type DetailState = {kind: UnifiedSearchKind; detailKey: string} | null

type PublicLookups = {
  nycRows: Map<string, NycPayrollRow>
  nycByAgency: Map<string, NycPayrollRow[]>
  nycMeta: {fiscalYear: number; sourceUrl: string}
  federalByKey: Map<string, FederalPayRow>
  federalByAgency: Map<string, FederalPayRow[]>
  federalSource: string
  nonprofitByEin: Map<string, NonprofitPayRow>
  nonprofitApi: string
  secByEmployerId: Map<string, SecCompanyMetrics>
}

type Props = {
  index: JohnPayIndex
  unified: UnifiedSearchIndex
  lookups: PublicLookups
  query: string
  dataset: DatasetFilter
  detail: DetailState
  onDetail: (d: DetailState) => void
}

export function UnifiedSearchView({
  index,
  unified,
  lookups,
  query,
  dataset,
  detail,
  onDetail,
}: Props) {
  const [sort, setSort] = useState<SortMode>('pay')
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
    if (dataset === 'nyc' || dataset === 'all') base.push({id: 'overtime', label: 'Highest overtime'})
    if (dataset === 'company' || dataset === 'all')
      base.push({id: 'ceoRatio', label: 'CEO pay ratio'}, {id: 'revPerEmp', label: 'Rev / employee'})
    return base
  }, [dataset])

  const list = useMemo(() => {
    const filtered = filterRecords(unified.records, dataset, query)
    const sorted = sortRecords(filtered, sort)
    const ranked = query.trim() ? rankAgencyAliasFirst(sorted, query) : sorted
    if (!query.trim() && dataset === 'all') return balancedHomeMix(ranked, 7)
    return ranked.slice(0, 120)
  }, [unified.records, dataset, query, sort])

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

  const backToSearch = useCallback(() => {
    onDetail(null)
    setRoleFilter('')
    setCompare(false)
  }, [onDetail])

  if (detail) {
    return (
      <>
        <button type="button" className="jp-back" onClick={backToSearch}>
          ← Back to Search
        </button>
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
          onJobDetailKey={(detailKey) => {
            onDetail({kind: 'job', detailKey})
            const meta = resolveJobDetailMeta(detailKey, jobMeta)
            if (meta) setJobMetroId(defaultMetroIdForSoc(meta.soc))
          }}
        />
      </>
    )
  }

  const resultLabel =
    list.length === 1 ? '1 result' : `${list.length.toLocaleString('en-US')} results`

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

      <ul className="jp-result-list jp-result-surface" aria-label="Search results">
        {list.map((r) => {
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
        key={detail.detailKey}
        company={company}
        employers={index.employers}
        roleFilter={roleFilter}
        onRoleFilter={onRoleFilter}
        roles={roles}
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

  if (detail.kind === 'federal') {
    const row = lookups.federalByKey.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Federal row not found.</p>
    return <FederalPayDetail row={row} sourceLabel={lookups.federalSource} />
  }

  if (detail.kind === 'nonprofit') {
    const row = lookups.nonprofitByEin.get(detail.detailKey)
    if (!row) return <p className="jp-muted">Nonprofit not found.</p>
    return <NonprofitDetail row={row} sourceApi={lookups.nonprofitApi} />
  }

  if (detail.kind === 'sec-company') {
    const metrics = lookups.secByEmployerId.get(detail.detailKey)
    if (!metrics) return <p className="jp-muted">SEC metrics not found.</p>
    return <SecCompanyDetail metrics={metrics} />
  }

  return null
}