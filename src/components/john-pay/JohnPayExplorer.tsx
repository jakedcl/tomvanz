'use client'

import {CompanyPanel} from '@/components/john-pay/CompanyPanel'
import {ExploreHomePanel} from '@/components/john-pay/ExploreHomePanel'
import {JobPanel} from '@/components/john-pay/JobPanel'
import {PayMapPanelLazy} from '@/components/john-pay/PayMapLazy'
import {SearchBar, type SearchSuggestion} from '@/components/john-pay/SearchBar'
import {humanizeLabel} from '@/components/john-pay/display'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {PAY_STARTER_CHIPS} from '@/lib/john-pay/starter-chips'
import {ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import type {JohnPayIndex, PayCitiesMap} from '@/lib/john-pay/types'
import {useCallback, useMemo, useState} from 'react'

type Tab = 'search' | 'map'
type ExploreView = 'home' | 'company' | 'job'

type Props = {
  index: JohnPayIndex
  citiesMap: PayCitiesMap
}

export function JohnPayExplorer({index, citiesMap}: Props) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('search')
  const [exploreView, setExploreView] = useState<ExploreView>('home')
  const [companyId, setCompanyId] = useState<string | null>(null)
  const [jobKey, setJobKey] = useState<string | null>(null)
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
    for (const chip of index.starterChips.jobs) {
      if (!map.has(chip.key)) {
        const soc = chip.key.split('::')[0] ?? chip.key
        map.set(chip.key, {title: chip.label, soc, filings: 0})
      }
    }
    for (const emp of index.employers) {
      for (const r of emp.roles) {
        const key = `${r.soc}::${r.title}`
        if (!map.has(key)) map.set(key, {title: r.title, soc: r.soc, filings: r.filings})
      }
    }
    return map
  }, [index])

  const popularJobs = useMemo(
    () =>
      index.search.jobs
        .slice()
        .sort((a, b) => b.filings - a.filings)
        .slice(0, 8)
        .map((j) => ({key: j.key, title: j.title})),
    [index.search.jobs],
  )

  const suggestions = useMemo((): SearchSuggestion[] => {
    const q = query.trim().toLowerCase()
    if (q.length < 1) return []
    const out: SearchSuggestion[] = []
    for (const c of index.search.companies) {
      if (c.name.toLowerCase().includes(q)) {
        out.push({kind: 'company', id: c.id, label: c.name, sub: `${c.filings.toLocaleString('en-US')} salaries`})
      }
      if (out.length >= 8) break
    }
    if (out.length < 12) {
      for (const j of index.search.jobs) {
        if (j.title.toLowerCase().includes(q)) {
          out.push({kind: 'job', key: j.key, label: j.title})
        }
        if (out.length >= 12) break
      }
    }
    return out
  }, [query, index.search])

  const selectedCompany = companyId ? employersById[companyId] ?? null : null
  const selectedJob = jobKey ? jobMeta.get(jobKey) ?? null : null

  const goHome = useCallback(() => {
    setExploreView('home')
    setCompanyId(null)
    setJobKey(null)
    setRoleFilter('')
    setQuery('')
    setCompare(false)
  }, [])

  const selectJob = useCallback((key: string, label: string) => {
    setTab('search')
    setExploreView('job')
    setCompanyId(null)
    setJobKey(key)
    setQuery(label)
  }, [])

  const openCompany = useCallback(
    (id: string) => {
      setTab('search')
      setExploreView('company')
      setJobKey(null)
      setCompanyId(id)
      const name = employersById[id]?.name
      if (name) setQuery(humanizeLabel(name))
    },
    [employersById],
  )

  const filteredRoles = useMemo(() => {
    if (!selectedCompany) return []
    const q = roleFilter.trim().toLowerCase()
    return selectedCompany.roles.filter((r) => !q || r.title.toLowerCase().includes(q))
  }, [roleFilter, selectedCompany])

  const ladderA = useMemo(
    () => (selectedJob ? ladderFromSnapshot(selectedJob.soc, metroId) : null),
    [selectedJob, metroId],
  )
  const ladderB = useMemo(
    () => (selectedJob && compare ? ladderFromSnapshot(selectedJob.soc, metroB) : null),
    [compare, metroB, selectedJob],
  )

  const metroLabel = (id: string) => JOHN_PAY_METROS.find((m) => m.id === id)?.label ?? id

  return (
    <div className="jp-shell">
      <header className="jp-header">
        <h1 className="jp-title">Public Salary Search</h1>
        <p className="jp-lead">
          Search real U.S. government pay records: company H-1B filings (DOL), job &amp; city averages
          (BLS), and CEO pay ratios (SEC).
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
            onQueryChange={setQuery}
            suggestions={suggestions}
            onPick={(s) => {
              if (s.kind === 'company') openCompany(s.id)
              else selectJob(s.key, s.label)
            }}
          />

          <div className="jp-chips-scroll jp-scroll-hide" role="list" aria-label="Quick picks">
            {PAY_STARTER_CHIPS.map((chip) => (
              <button
                key={chip.kind === 'company' ? chip.id : chip.key}
                type="button"
                role="listitem"
                className={chip.kind === 'job' ? 'jp-chip jp-chip-job' : 'jp-chip'}
                onClick={() =>
                  chip.kind === 'company' ? openCompany(chip.id) : selectJob(chip.key, chip.label)
                }
              >
                {chip.label}
              </button>
            ))}
          </div>

          {exploreView === 'home' ? (
            <ExploreHomePanel
              employers={index.employers}
              employerListSize={index.meta.employerCount}
              popularJobs={popularJobs}
              onOpenCompany={openCompany}
              onPickJob={selectJob}
            />
          ) : null}

          {exploreView === 'company' ? (
            <>
              <button type="button" className="jp-back" onClick={goHome}>
                ← All companies
              </button>
              <CompanyPanel
                key={companyId ?? 'none'}
                company={selectedCompany}
                employers={index.employers}
                roleFilter={roleFilter}
                onRoleFilter={setRoleFilter}
                roles={filteredRoles}
              />
            </>
          ) : null}

          {exploreView === 'job' ? (
            <>
              <button type="button" className="jp-back" onClick={goHome}>
                ← All companies
              </button>
              <JobPanel
                job={selectedJob}
                jobKey={jobKey}
                jobOptions={index.search.jobs.slice(0, 120)}
                onJobKey={(key) => {
                  setJobKey(key)
                  const meta = jobMeta.get(key)
                  if (meta) setQuery(meta.title)
                }}
                metroId={metroId}
                onMetro={setMetroId}
                compare={compare}
                onCompare={setCompare}
                metroB={metroB}
                onMetroB={setMetroB}
                ladderA={ladderA}
                ladderB={ladderB}
                metroLabel={metroLabel}
              />
            </>
          ) : null}
        </>
      ) : null}

      {tab === 'map' ? (
        <PayMapPanelLazy
          citiesMap={citiesMap}
          companyOptions={index.search.companies}
          jobOptions={index.search.jobs}
          onOpenCompany={openCompany}
        />
      ) : null}

      <footer className="jp-footer">
        <p>Base pay only (no stock/bonuses) · U.S. DOL, BLS &amp; SEC public data</p>
      </footer>
    </div>
  )
}