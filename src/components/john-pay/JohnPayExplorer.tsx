'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {CompanyPanel} from '@/components/john-pay/CompanyPanel'
import {JobPanel} from '@/components/john-pay/JobPanel'
import {LeaderboardPanel} from '@/components/john-pay/LeaderboardPanel'
import {PayMapPanelLazy} from '@/components/john-pay/PayMapLazy'
import {SearchBar, type SearchSuggestion} from '@/components/john-pay/SearchBar'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {PAY_STARTER_CHIPS} from '@/lib/john-pay/starter-chips'
import type {BlsOewsSnapshot} from '@/lib/john-pay/types'
import {ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import type {JohnPayIndex, PayCitiesMap} from '@/lib/john-pay/types'
import {useCallback, useMemo, useState} from 'react'

type Mode = 'company' | 'job' | 'leaderboard' | 'map'

type Props = {
  index: JohnPayIndex
  blsMeta: BlsOewsSnapshot['release']
  citiesMap: PayCitiesMap
}

export function JohnPayExplorer({index, blsMeta, citiesMap}: Props) {
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<Mode>('company')
  const [companyId, setCompanyId] = useState<string | null>(
    index.starterChips.companies[0]?.id ?? index.search.companies[0]?.id ?? null,
  )
  const [jobKey, setJobKey] = useState<string | null>(
    index.starterChips.jobs[0]?.key ?? index.search.jobs[0]?.key ?? null,
  )
  const [roleFilter, setRoleFilter] = useState('')
  const [metroId, setMetroId] = useState('national')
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

  const suggestions = useMemo((): SearchSuggestion[] => {
    const q = query.trim().toLowerCase()
    if (q.length < 1) return []
    const out: SearchSuggestion[] = []
    for (const c of index.search.companies) {
      if (c.name.toLowerCase().includes(q)) {
        out.push({kind: 'company', id: c.id, label: c.name, sub: `${c.filings} certified filings`})
      }
      if (out.length >= 8) break
    }
    if (out.length < 12) {
      for (const j of index.search.jobs) {
        if (j.title.toLowerCase().includes(q)) {
          out.push({kind: 'job', key: j.key, label: j.title, sub: j.soc})
        }
        if (out.length >= 12) break
      }
    }
    return out
  }, [query, index.search])

  const selectedCompany = companyId ? employersById[companyId] ?? null : null
  const selectedJob = jobKey ? jobMeta.get(jobKey) ?? null : null

  const selectJob = useCallback((key: string, label: string) => {
    setMode('job')
    setJobKey(key)
    setQuery(label)
  }, [])

  const openCompany = useCallback((id: string) => {
    setMode('company')
    setCompanyId(id)
    const name = employersById[id]?.name
    if (name) setQuery(name)
  }, [employersById])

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
        <h1 className="jp-title">Pay explorer</h1>
        <p className="jp-lead">
          Official H-1B salary disclosures and BLS market wages — base pay only, no stock or bonuses.
        </p>
      </header>

      <SearchBar
        query={query}
        onQueryChange={setQuery}
        suggestions={suggestions}
        onPick={(s) => {
          if (s.kind === 'company') openCompany(s.id)
          else selectJob(s.key, s.label)
        }}
      />

      <div className="jp-chips-scroll" role="list" aria-label="Quick start">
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

      <div className="jp-tabs jp-tabs-segmented" role="tablist" aria-label="Pay explorer mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'company'}
          className={mode === 'company' ? 'jp-tab jp-tab-active' : 'jp-tab'}
          onClick={() => setMode('company')}
        >
          Stalk a company
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'job'}
          className={mode === 'job' ? 'jp-tab jp-tab-active' : 'jp-tab'}
          onClick={() => setMode('job')}
        >
          Explore a job &amp; city
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'leaderboard'}
          className={mode === 'leaderboard' ? 'jp-tab jp-tab-active' : 'jp-tab'}
          onClick={() => setMode('leaderboard')}
        >
          Top payers
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'map'}
          className={mode === 'map' ? 'jp-tab jp-tab-active' : 'jp-tab'}
          onClick={() => setMode('map')}
        >
          Map
        </button>
      </div>

      {mode === 'company' ? (
        <CompanyPanel
          company={selectedCompany}
          employers={index.employers}
          roleFilter={roleFilter}
          onRoleFilter={setRoleFilter}
          roles={filteredRoles}
        />
      ) : null}
      {mode === 'job' ? (
        <JobPanel
          job={selectedJob}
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
      ) : null}
      {mode === 'leaderboard' ? (
        <LeaderboardPanel employers={index.employers} onOpenCompany={openCompany} />
      ) : null}
      {mode === 'map' ? (
        <PayMapPanelLazy
          citiesMap={citiesMap}
          companyOptions={index.search.companies}
          jobOptions={index.search.jobs}
          onOpenCompany={openCompany}
        />
      ) : null}

      <footer className="jp-footer">
        <p>
          H-1B figures: U.S. DOL OFLC certified LCA disclosures, {index.meta.dol.label} (base salary only; excludes
          equity and bonuses). Source:{' '}
          <a href={index.meta.dol.sourceUrl} target="_blank" rel="noreferrer">
            dol.gov foreign labor performance data
          </a>
          .
        </p>
        <p>
          Market wages: U.S. BLS Occupational Employment and Wage Statistics (OEWS), release year {blsMeta.year} (
          {blsMeta.period}). CEO pay ratios from SEC EDGAR DEF 14A where available. {index.meta.filters.description}
        </p>
      </footer>
    </div>
  )
}