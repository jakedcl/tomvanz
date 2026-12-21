'use client'

import {CompanyPanel} from '@/components/john-pay/CompanyPanel'
import {JobPanel} from '@/components/john-pay/JobPanel'
import {
  FederalPayDetail,
  NonprofitDetail,
  NycPayrollDetail,
  SecCompanyDetail,
} from '@/components/john-pay/PublicDatasetPanels'
import {formatUsd} from '@/components/john-pay/format'
import {badgeForKind} from '@/lib/john-pay/unified-search-logic'
import {
  balancedHomeMix,
  filterRecords,
  sortRecords,
  type DatasetFilter,
  type SortMode,
} from '@/lib/john-pay/unified-search-logic'
import {adjustNominalPay, rppForMetro, rppForNyc} from '@/lib/john-pay/col-adjust'
import type {
  BeaRppSnapshot,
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
import {ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import {useCallback, useMemo, useState} from 'react'

type DetailState = {kind: UnifiedSearchKind; detailKey: string} | null

type PublicLookups = {
  nycRows: Map<string, NycPayrollRow>
  nycMeta: {fiscalYear: number; sourceUrl: string}
  federalByKey: Map<string, FederalPayRow>
  federalSource: string
  nonprofitByEin: Map<string, NonprofitPayRow>
  nonprofitApi: string
  secByEmployerId: Map<string, SecCompanyMetrics>
}

type Props = {
  index: JohnPayIndex
  unified: UnifiedSearchIndex
  bea: BeaRppSnapshot | null
  lookups: PublicLookups
  query: string
  colAdjusted: boolean
  onColAdjusted: (v: boolean) => void
  detail: DetailState
  onDetail: (d: DetailState) => void
}

const DATASET_OPTIONS: {id: DatasetFilter; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'company', label: 'Companies'},
  {id: 'job', label: 'Jobs'},
  {id: 'nyc', label: 'NYC Payroll'},
  {id: 'federal', label: 'Federal'},
  {id: 'nonprofit', label: 'Nonprofits'},
]

function payWithCol(
  record: UnifiedSearchRecord,
  bea: BeaRppSnapshot | null,
  colAdjusted: boolean,
): {display: number | null; rpp: number | null} {
  if (record.pay == null) return {display: null, rpp: null}
  const rpp =
    record.metroId === 'nyc'
      ? rppForNyc(bea)
      : record.metroId && record.metroId !== 'national'
        ? rppForMetro(bea, record.metroId)
        : null
  if (!colAdjusted || rpp == null) return {display: record.pay, rpp: null}
  const adj = adjustNominalPay(record.pay, rpp)
  return {display: adj ?? record.pay, rpp}
}

export function UnifiedSearchView({
  index,
  unified,
  bea,
  lookups,
  query,
  colAdjusted,
  onColAdjusted,
  detail,
  onDetail,
}: Props) {
  const [dataset, setDataset] = useState<DatasetFilter>('all')
  const [sort, setSort] = useState<SortMode>('pay')
  const [roleFilter, setRoleFilter] = useState('')
  const [metroId, setMetroId] = useState('sf')
  const [compare, setCompare] = useState(false)
  const [metroB, setMetroB] = useState('austin')

  const employersById = useMemo(
    () => Object.fromEntries(index.employers.map((e) => [e.id, e])),
    [index.employers],
  )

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
    if (!query.trim() && dataset === 'all') return balancedHomeMix(sorted, 7)
    return sorted.slice(0, 120)
  }, [unified.records, dataset, query, sort])

  const openRecord = useCallback(
    (r: UnifiedSearchRecord) => {
      onDetail({kind: r.kind, detailKey: r.detailKey})
      setRoleFilter('')
      setCompare(false)
    },
    [onDetail],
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
          metroId={metroId}
          onMetro={setMetroId}
          compare={compare}
          onCompare={setCompare}
          metroB={metroB}
          onMetroB={setMetroB}
          colAdjusted={colAdjusted}
          bea={bea}
        />
      </>
    )
  }

  return (
    <>
      <div className="jp-unified-toolbar" role="toolbar" aria-label="Filter and sort results">
        <div className="jp-unified-toolbar-row">
          <div className="jp-dataset-pills" role="group" aria-label="Dataset">
            {DATASET_OPTIONS.map((d) => (
              <button
                key={d.id}
                type="button"
                className={dataset === d.id ? 'jp-dataset-pill jp-dataset-pill-active' : 'jp-dataset-pill'}
                onClick={() => setDataset(d.id)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
        <div className="jp-unified-toolbar-row jp-unified-toolbar-meta">
          <label className="jp-picker-label" htmlFor="jp-sort-select">
            Sort
          </label>
          <select
            id="jp-sort-select"
            className="jp-select jp-select-compact"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
          >
            {sortOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <label className="jp-col-toggle">
            <input
              type="checkbox"
              checked={colAdjusted}
              onChange={(e) => onColAdjusted(e.target.checked)}
            />
            <span>Cost-of-living adjusted</span>
          </label>
        </div>
      </div>

      <ul className="jp-result-list" aria-label="Search results">
        {list.map((r) => {
          const {display, rpp} = payWithCol(r, bea, colAdjusted)
          const badge = r.badge ?? badgeForKind(r.kind)
          const secondary =
            r.secondaryLabel ??
            (r.secondaryStat != null && r.kind === 'company' && r.secondaryStat > 100
              ? `CEO ratio ${r.secondaryStat}:1`
              : r.records != null
                ? `${r.records.toLocaleString()} records`
                : null)
          return (
            <li key={r.id}>
              <button type="button" className="jp-result-row" onClick={() => openRecord(r)}>
                <span className="jp-result-main">
                  <span className="jp-result-title">{r.title}</span>
                  {r.subtitle ? <span className="jp-result-sub">{r.subtitle}</span> : null}
                </span>
                <span className="jp-result-meta">
                  <span className="jp-result-badge">{badge}</span>
                  {secondary ? <span className="jp-result-secondary">{secondary}</span> : null}
                  <span className="jp-result-pay">
                    {display != null ? formatUsd(display) : '—'}
                    {colAdjusted && rpp != null ? (
                      <span className="jp-col-tag">COL-adj</span>
                    ) : null}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {colAdjusted && bea?.year ? (
        <p className="jp-col-footnote">
          COL uses U.S. BEA Regional Price Parities ({bea.year}); U.S. average = 100.
        </p>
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
  colAdjusted,
  bea,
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
  colAdjusted: boolean
  bea: BeaRppSnapshot | null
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
    const meta = jobMeta.get(detail.detailKey) ?? null
    const ladderA = meta ? ladderFromSnapshot(meta.soc, metroId) : null
    const ladderB = meta && compare ? ladderFromSnapshot(meta.soc, metroB) : null
    return (
      <JobPanel
        job={meta}
        jobKey={detail.detailKey}
        jobOptions={index.search.jobs.slice(0, 120)}
        onJobKey={() => {}}
        metroId={metroId}
        onMetro={onMetro}
        compare={compare}
        onCompare={onCompare}
        metroB={metroB}
        onMetroB={onMetroB}
        ladderA={ladderA}
        ladderB={ladderB}
        metroLabel={metroLabel}
        colAdjusted={colAdjusted}
        bea={bea}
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
        colAdjusted={colAdjusted}
        bea={bea}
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