'use client'

import {PayMapPanelLazy} from '@/components/john-pay/PayMapLazy'
import {SearchBar, type SearchSuggestion} from '@/components/john-pay/SearchBar'
import {UnifiedSearchView} from '@/components/john-pay/UnifiedSearchView'
import {ViewModeToggle} from '@/components/john-pay/ViewModeToggle'
import {PAY_STARTER_CHIPS} from '@/lib/john-pay/starter-chips'
import {formatUnifiedRecordDisplay} from '@/lib/john-pay/format-unified-display'
import {sourceBadgeLabel} from '@/lib/john-pay/source-badge'
import {
  DATASET_TAB_OPTIONS,
  filterRecords,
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
type DetailState = {kind: UnifiedSearchKind; detailKey: string} | null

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

  const lookups = useMemo(() => {
    const nycRows = new Map<string, NycPayrollRow>()
    for (const row of publicBundle.nyc.rows) {
      nycRows.set(`${row.agency}::${row.title}`, row)
    }
    const federalByKey = new Map(publicBundle.federal.rows.map((r) => [r.key, r]))
    const nonprofitByEin = new Map(publicBundle.nonprofit.rows.map((r) => [String(r.ein), r]))
    const secByEmployerId = new Map(publicBundle.secMetrics.companies.map((c) => [c.employerId, c]))
    return {
      nycRows,
      nycMeta: {
        fiscalYear: publicBundle.nyc.fiscalYear,
        sourceUrl: publicBundle.nyc.sourceUrl,
      },
      federalByKey,
      federalSource: publicBundle.federal.sourceLabel,
      nonprofitByEin,
      nonprofitApi: publicBundle.nonprofit.sourceApi,
      secByEmployerId,
    }
  }, [publicBundle])

  const blsJobOptions = useMemo(() => listAllBlsJobOptions(), [])

  const recordsById = useMemo(
    () => Object.fromEntries(publicBundle.unified.records.map((r) => [r.id, r])),
    [publicBundle.unified.records],
  )

  const suggestions = useMemo((): SearchSuggestion[] => {
    const q = query.trim().toLowerCase()
    if (q.length < 1) return []
    const hits = filterRecords(publicBundle.unified.records, dataset, query).slice(0, 12)
    return hits.map((r) => {
      const display = formatUnifiedRecordDisplay(r)
      return {
        kind: 'unified' as const,
        recordId: r.id,
        label: display.title,
        sub: display.subtitle ?? undefined,
        sourceBadge: sourceBadgeLabel(r),
      }
    })
  }, [query, publicBundle.unified.records, dataset])

  const openRecordId = (recordId: string) => {
    const r = recordsById[recordId]
    if (!r) return
    setViewMode('list')
    setDetail({kind: r.kind, detailKey: r.detailKey})
  }

  return (
    <div className="jp-shell">
      <header className="jp-header jp-header-top">
        <div className="jp-header-main">
          <h1 className="jp-title">Public Salary Search</h1>
          <p className="jp-lead">
            Verified public pay: H-1B (DOL), jobs by city (BLS), NYC payroll, federal (OPM), nonprofits (990), SEC.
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
              setDetail(null)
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
              if (!q.trim()) setDetail(null)
            }}
            suggestions={suggestions}
            onPick={(s) => {
              if (s.kind === 'unified') {
                setQuery(s.label)
                openRecordId(s.recordId)
              }
            }}
          />

          <div className="jp-chips-scroll jp-scroll-hide" role="list" aria-label="Quick picks">
            {PAY_STARTER_CHIPS.map((chip) => (
              <button
                key={chip.query}
                type="button"
                role="listitem"
                className="jp-chip"
                onClick={() => {
                  setQuery(chip.query)
                  setDetail(null)
                }}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <UnifiedSearchView
            index={index}
            unified={publicBundle.unified}
            lookups={lookups}
            query={query}
            dataset={dataset}
            detail={detail}
            onDetail={setDetail}
          />
        </>
      ) : null}

      {viewMode === 'map' ? (
        <PayMapPanelLazy
          key={dataset}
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
            setDetail({kind: 'company', detailKey: id})
            const name = index.search.companies.find((c) => c.id === id)?.name
            if (name) setQuery(name)
          }}
          onOpenJob={(detailKey) => {
            setViewMode('list')
            setDataset('job')
            setDetail({kind: 'job', detailKey})
            setQuery('')
          }}
          onOpenNyc={(detailKey) => {
            setViewMode('list')
            setDataset('nyc')
            setDetail({kind: 'nyc', detailKey})
          }}
          onOpenNonprofit={(ein) => {
            setViewMode('list')
            setDataset('nonprofit')
            setDetail({kind: 'nonprofit', detailKey: ein})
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