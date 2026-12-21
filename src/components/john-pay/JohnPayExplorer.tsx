'use client'

import {PayMapPanelLazy} from '@/components/john-pay/PayMapLazy'
import {SearchBar, type SearchSuggestion} from '@/components/john-pay/SearchBar'
import {UnifiedSearchView} from '@/components/john-pay/UnifiedSearchView'
import {PAY_STARTER_CHIPS} from '@/lib/john-pay/starter-chips'
import {filterRecords} from '@/lib/john-pay/unified-search-logic'
import type {
  BeaRppSnapshot,
  FederalPayRow,
  JohnPayIndex,
  NonprofitPayRow,
  NycPayrollRow,
  PayCitiesMap,
  SecCompanyMetrics,
  UnifiedSearchIndex,
  UnifiedSearchKind,
} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

type Tab = 'search' | 'map'
type DetailState = {kind: UnifiedSearchKind; detailKey: string} | null

export type JohnPayPublicBundle = {
  unified: UnifiedSearchIndex
  bea: BeaRppSnapshot | null
  nyc: {fiscalYear: number; sourceUrl: string; rows: NycPayrollRow[]}
  federal: {sourceLabel: string; rows: FederalPayRow[]}
  nonprofit: {sourceApi: string; rows: NonprofitPayRow[]}
  secMetrics: {companies: SecCompanyMetrics[]}
}

type Props = {
  index: JohnPayIndex
  citiesMap: PayCitiesMap
  publicBundle: JohnPayPublicBundle
}

export function JohnPayExplorer({index, citiesMap, publicBundle}: Props) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('search')
  const [colAdjusted, setColAdjusted] = useState(false)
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

  const recordsById = useMemo(
    () => Object.fromEntries(publicBundle.unified.records.map((r) => [r.id, r])),
    [publicBundle.unified.records],
  )

  const suggestions = useMemo((): SearchSuggestion[] => {
    const q = query.trim().toLowerCase()
    if (q.length < 1) return []
    const hits = filterRecords(publicBundle.unified.records, 'all', query).slice(0, 12)
    return hits.map((r) => ({
      kind: 'unified' as const,
      recordId: r.id,
      label: r.title,
      sub: r.subtitle ?? r.badge ?? undefined,
    }))
  }, [query, publicBundle.unified.records])

  const openRecordId = (recordId: string) => {
    const r = recordsById[recordId]
    if (!r) return
    setTab('search')
    setDetail({kind: r.kind, detailKey: r.detailKey})
  }

  return (
    <div className="jp-shell">
      <header className="jp-header">
        <h1 className="jp-title">Public Salary Search</h1>
        <p className="jp-lead">
          Search verified U.S. public pay data: H-1B employers (DOL), jobs by city (BLS), NYC payroll,
          federal civilian salaries (OPM), nonprofits (IRS Form 990), and public companies (SEC).
        </p>
      </header>

      <div className="jp-tabs jp-tabs-segmented jp-tabs-two" role="tablist" aria-label="Public salary search">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'search'}
          className={tab === 'search' ? 'jp-tab jp-tab-active' : 'jp-tab'}
          onClick={() => setTab('search')}
        >
          Search
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'map'}
          className={tab === 'map' ? 'jp-tab jp-tab-active' : 'jp-tab'}
          onClick={() => setTab('map')}
        >
          Map
        </button>
      </div>

      {tab === 'search' ? (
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
                openRecordId(s.recordId)
                return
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
            bea={publicBundle.bea}
            lookups={lookups}
            query={query}
            colAdjusted={colAdjusted}
            onColAdjusted={setColAdjusted}
            detail={detail}
            onDetail={setDetail}
          />
        </>
      ) : null}

      {tab === 'map' ? (
        <PayMapPanelLazy
          citiesMap={citiesMap}
          companyOptions={index.search.companies}
          jobOptions={index.search.jobs}
          bea={publicBundle.bea}
          colAdjusted={colAdjusted}
          onColAdjusted={setColAdjusted}
          onOpenCompany={(id) => {
            setTab('search')
            setDetail({kind: 'company', detailKey: id})
            const name = index.search.companies.find((c) => c.id === id)?.name
            if (name) setQuery(name)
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