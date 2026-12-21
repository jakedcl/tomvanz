'use client'

import {PayMapPanelLazy} from '@/components/john-pay/PayMapLazy'
import {SearchBar} from '@/components/john-pay/SearchBar'
import {UnifiedSearchView} from '@/components/john-pay/UnifiedSearchView'
import {ViewModeToggle} from '@/components/john-pay/ViewModeToggle'
import {federalAgencyGroupKey} from '@/lib/john-pay/agency-keys'
import {starterChipsForDataset} from '@/lib/john-pay/starter-chips'
import {
  DATASET_TAB_OPTIONS,
  type DatasetFilter,
} from '@/lib/john-pay/unified-search-logic'
import {listAllBlsJobOptions} from '@/lib/john-pay/bls-job-options'
import type {
  FederalPayRow,
  JohnPayIndex,
  JohnPayMapLayers,
  NonprofitPayRow,
  NycPayrollRow,
  PayCitiesMap,
  SecCompanyMetrics,
  UnifiedSearchIndex,
  UnifiedSearchKind,
} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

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
  federal: {sourceLabel: string; rows: FederalPayRow[]}
  nonprofit: {sourceApi: string; rows: NonprofitPayRow[]}
  secMetrics: {companies: SecCompanyMetrics[]}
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
  const [detail, setDetail] = useState<DetailState>(null)
  const [detailReturn, setDetailReturn] = useState<PayDetailState | null>(null)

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
    return {
      nycRows,
      nycByAgency,
      nycMeta: {
        fiscalYear: publicBundle.nyc.fiscalYear,
        sourceUrl: publicBundle.nyc.sourceUrl,
      },
      federalByKey,
      federalByAgency,
      federalSource: publicBundle.federal.sourceLabel,
      nonprofitByEin,
      nonprofitApi: publicBundle.nonprofit.sourceApi,
      secByEmployerId,
    }
  }, [publicBundle])

  const blsJobOptions = useMemo(() => listAllBlsJobOptions(), [])

  return (
    <div className="jp-shell">
      <header className="jp-header jp-header-top">
        <div className="jp-header-main">
          <h1 className="jp-title">Public Salary Search</h1>
          <p className="jp-lead">
            Public pay snapshots: H-1B filings (DOL), U.S. jobs (BLS), NYC employees, federal executive agencies (OPM), nonprofits &amp; charities (IRS 990), and SEC.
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
              setPayDetail(null)
              setDetailReturn(null)
            }}
          >
            {d.label}
          </button>
        ))}
      </div>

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
            lookups={lookups}
            query={query}
            dataset={dataset}
            detail={detail}
            detailReturn={detailReturn}
            onDetail={setPayDetail}
            onPushDetail={pushPayDetail}
            onDataset={setDataset}
            staticNonprofitEins={new Set(publicBundle.nonprofit.rows.map((r) => String(r.ein)))}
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
        />
      ) : null}

      <footer className="jp-footer">
        <p>
          Nominal base pay where noted · DOL, BLS, BEA, NYC Open Data, OPM FedScope, ProPublica 990, SEC
        </p>
      </footer>
    </div>
  )
}