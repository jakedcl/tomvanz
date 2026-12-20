'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {CompanyPanel} from '@/components/john-pay/CompanyPanel'
import {JobPanel} from '@/components/john-pay/JobPanel'
import {LeaderboardPanel} from '@/components/john-pay/LeaderboardPanel'
import {SearchBar, type SearchSuggestion} from '@/components/john-pay/SearchBar'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import type {BlsOewsSnapshot} from '@/lib/john-pay/types'
import {ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import type {JohnPayIndex} from '@/lib/john-pay/types'
import type {BlsWageLadder} from '@/lib/john-pay/types'
import {useCallback, useMemo, useState} from 'react'

type Mode = 'company' | 'job' | 'leaderboard'

type Props = {
  index: JohnPayIndex
  blsMeta: BlsOewsSnapshot['release']
}

export function JohnPayExplorer({index, blsMeta}: Props) {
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
  const [liveLadder, setLiveLadder] = useState<BlsWageLadder | null>(null)
  const [liveLadderB, setLiveLadderB] = useState<BlsWageLadder | null>(null)
  const [liveSource, setLiveSource] = useState<string | null>(null)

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

  const fetchLadder = useCallback(async (soc: string, area: string) => {
    const res = await fetch(`/api/john/pay/bls?soc=${encodeURIComponent(soc)}&area=${encodeURIComponent(area)}`)
    if (!res.ok) return null
    return (await res.json()) as {ladder: BlsWageLadder; source: string}
  }, [])

  const refreshJobLadders = useCallback(
    async (job: {soc: string}, area: string, areaB: string, comparing: boolean) => {
      const a = await fetchLadder(job.soc, area)
      setLiveLadder(a?.ladder ?? null)
      setLiveSource(a?.source ?? null)
      if (comparing) {
        const b = await fetchLadder(job.soc, areaB)
        setLiveLadderB(b?.ladder ?? null)
      } else {
        setLiveLadderB(null)
      }
    },
    [fetchLadder],
  )

  const selectJob = useCallback(
    (key: string, label: string) => {
      setMode('job')
      setJobKey(key)
      setQuery(label)
      setLiveLadder(null)
      setLiveLadderB(null)
      const job = jobMeta.get(key)
      if (job) void refreshJobLadders(job, metroId, metroB, compare)
    },
    [compare, jobMeta, metroB, metroId, refreshJobLadders],
  )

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

  const ladderA = liveLadder ?? (selectedJob ? ladderFromSnapshot(selectedJob.soc, metroId) : null)
  const ladderB =
    liveLadderB ?? (selectedJob && compare ? ladderFromSnapshot(selectedJob.soc, metroB) : null)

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

      <div className="jp-chips">
        {index.starterChips.companies.map((c) => (
          <button key={c.id} type="button" className="jp-chip" onClick={() => openCompany(c.id)}>
            {shortEmployer(humanizeLabel(c.label))}
          </button>
        ))}
        {index.starterChips.jobs.map((j) => (
          <button key={j.key} type="button" className="jp-chip jp-chip-job" onClick={() => selectJob(j.key, j.label)}>
            {humanizeLabel(j.label)}
          </button>
        ))}
      </div>

      <div className="jp-tabs" role="tablist">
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
          onClick={() => {
            setMode('job')
            if (selectedJob) void refreshJobLadders(selectedJob, metroId, metroB, compare)
          }}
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
          onMetro={(id) => {
            setMetroId(id)
            if (selectedJob) void refreshJobLadders(selectedJob, id, metroB, compare)
          }}
          compare={compare}
          onCompare={(next) => {
            setCompare(next)
            if (selectedJob) void refreshJobLadders(selectedJob, metroId, metroB, next)
          }}
          metroB={metroB}
          onMetroB={(id) => {
            setMetroB(id)
            if (selectedJob) void refreshJobLadders(selectedJob, metroId, id, compare)
          }}
          ladderA={ladderA}
          ladderB={ladderB}
          metroLabel={metroLabel}
          liveSource={liveSource}
        />
      ) : null}
      {mode === 'leaderboard' ? (
        <LeaderboardPanel employers={index.employers} onOpenCompany={openCompany} />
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

function shortEmployer(name: string) {
  return name.length > 28 ? `${name.slice(0, 26)}…` : name
}