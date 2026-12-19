'use client'

import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import {VsMarketBadge} from '@/components/john-pay/VsMarketBadge'
import {WageLadder} from '@/components/john-pay/WageLadder'
import type {BlsOewsSnapshot} from '@/lib/john-pay/types'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {ladderFromSnapshot, medianFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import type {EmployerRecord, JohnPayIndex} from '@/lib/john-pay/types'
import type {BlsWageLadder} from '@/lib/john-pay/types'
import {useCallback, useMemo, useState} from 'react'

type Mode = 'company' | 'job'

type Props = {
  index: JohnPayIndex
  blsMeta: BlsOewsSnapshot['release']
}

type Suggestion =
  | {kind: 'company'; id: string; label: string; sub?: string}
  | {kind: 'job'; key: string; label: string; sub?: string}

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
    for (const emp of index.employers) {
      for (const r of emp.roles) {
        const key = `${r.soc}::${r.title}`
        if (!map.has(key)) map.set(key, {title: r.title, soc: r.soc, filings: r.filings})
      }
    }
    return map
  }, [index])

  const suggestions = useMemo((): Suggestion[] => {
    const q = query.trim().toLowerCase()
    if (q.length < 1) return []
    const out: Suggestion[] = []
    for (const c of index.search.companies) {
      if (c.name.toLowerCase().includes(q)) {
        out.push({kind: 'company', id: c.id, label: c.name, sub: `${c.filings} certified filings`})
      }
      if (out.length >= 8) break
    }
    if (out.length < 8) {
      for (const j of index.search.jobs) {
        if (j.title.toLowerCase().includes(q)) {
          out.push({kind: 'job', key: j.key, label: j.title, sub: j.soc})
        }
        if (out.length >= 12) break
      }
    }
    return out
  }, [query, index.search])

  const selectedCompany: EmployerRecord | null = companyId ? employersById[companyId] ?? null : null
  const selectedJob = jobKey ? jobMeta.get(jobKey) ?? null : null

  const fetchLadder = useCallback(async (soc: string, area: string) => {
    const res = await fetch(`/api/john/pay/bls?soc=${encodeURIComponent(soc)}&area=${encodeURIComponent(area)}`)
    if (!res.ok) return null
    const data = (await res.json()) as {ladder: BlsWageLadder; source: string}
    return data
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

  const filteredRoles = useMemo(() => {
    if (!selectedCompany) return []
    const q = roleFilter.trim().toLowerCase()
    return selectedCompany.roles.filter((r) => !q || r.title.toLowerCase().includes(q))
  }, [roleFilter, selectedCompany])

  const ladderA =
    liveLadder ?? (selectedJob ? ladderFromSnapshot(selectedJob.soc, metroId) : null)
  const ladderB =
    liveLadderB ?? (selectedJob && compare ? ladderFromSnapshot(selectedJob.soc, metroB) : null)

  const metroLabel = (id: string) => JOHN_PAY_METROS.find((m) => m.id === id)?.label ?? id

  function pickSuggestion(s: Suggestion) {
    setQuery(s.label)
    if (s.kind === 'company') {
      setMode('company')
      setCompanyId(s.id)
    } else {
      selectJob(s.key, s.label)
    }
  }

  return (
    <div className="jp-shell">
      <header className="jp-header">
        <h1 className="jp-title">Pay explorer</h1>
        <p className="jp-lead">Official H-1B salary disclosures and BLS market wages — base pay only, no stock or bonuses.</p>
      </header>

      <div className="jp-search-wrap">
        <label className="jp-sr-only" htmlFor="jp-search">
          Search a company or job
        </label>
        <input
          id="jp-search"
          className="jp-search"
          placeholder="Search a company or job…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
        {suggestions.length > 0 ? (
          <ul className="jp-suggestions" role="listbox">
            {suggestions.map((s) => (
              <li key={`${s.kind}-${s.kind === 'company' ? s.id : s.key}`}>
                <button type="button" className="jp-suggestion" onClick={() => pickSuggestion(s)}>
                  <span className="jp-suggestion-kind">{s.kind === 'company' ? 'Company' : 'Job'}</span>
                  <span>{s.label}</span>
                  {s.sub ? <span className="jp-muted">{s.sub}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="jp-chips">
        {index.starterChips.companies.map((c) => (
          <button
            key={c.id}
            type="button"
            className="jp-chip"
            onClick={() => {
              setMode('company')
              setCompanyId(c.id)
              setQuery(c.label)
            }}
          >
            {shortEmployer(c.label)}
          </button>
        ))}
        {index.starterChips.jobs.map((j) => (
          <button
            key={j.key}
            type="button"
            className="jp-chip jp-chip-job"
            onClick={() => selectJob(j.key, j.label)}
          >
            {j.label}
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
      </div>

      {mode === 'company' ? (
        <CompanyPanel
          company={selectedCompany}
          roleFilter={roleFilter}
          onRoleFilter={setRoleFilter}
          roles={filteredRoles}
        />
      ) : (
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
      )}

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
          {blsMeta.period}). {index.meta.filters.description}
        </p>
      </footer>
    </div>
  )
}

function shortEmployer(name: string) {
  return name.length > 28 ? `${name.slice(0, 26)}…` : name
}

function CompanyPanel({
  company,
  roles,
  roleFilter,
  onRoleFilter,
}: {
  company: EmployerRecord | null
  roles: EmployerRecord['roles']
  roleFilter: string
  onRoleFilter: (v: string) => void
}) {
  if (!company) {
    return <p className="jp-panel jp-muted">Pick a company from search or a chip above.</p>
  }
  return (
    <section className="jp-panel">
      <h2 className="jp-panel-title">{company.name}</h2>
      <div className="jp-stat-grid">
        <Stat label="Median base salary" value={formatUsd(company.median)} large />
        <Stat label="Typical range (25th–75th)" value={`${formatUsdShort(company.p25)} – ${formatUsdShort(company.p75)}`} />
        <Stat label="Certified filings" value={company.filings.toLocaleString('en-US')} />
        <Stat label="Top cities" value={company.topCities.slice(0, 4).join(' · ') || '—'} />
      </div>

      <label className="jp-field-label" htmlFor="jp-role-filter">
        Filter roles
      </label>
      <input
        id="jp-role-filter"
        className="jp-input"
        placeholder="Search job titles at this company…"
        value={roleFilter}
        onChange={(e) => onRoleFilter(e.target.value)}
      />

      <ul className="jp-role-list">
        {roles.map((r) => (
          <li key={`${r.soc}-${r.title}`} className="jp-role-row">
            <div className="jp-role-head">
              <h3 className="jp-role-title">{r.title}</h3>
              <VsMarketBadge companyMedian={r.median} soc={r.soc} />
            </div>
            <p className="jp-muted jp-role-meta">
              {r.filings} filings · {formatUsdShort(r.min)} – {formatUsdShort(r.max)} disclosed · median{' '}
              {formatUsd(r.median)}
              {r.sampleCities.length ? ` · ${r.sampleCities.join(', ')}` : ''}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function JobPanel({
  job,
  metroId,
  onMetro,
  compare,
  onCompare,
  metroB,
  onMetroB,
  ladderA,
  ladderB,
  metroLabel,
  liveSource,
}: {
  job: {title: string; soc: string} | null
  metroId: string
  onMetro: (id: string) => void
  compare: boolean
  onCompare: (v: boolean) => void
  metroB: string
  onMetroB: (id: string) => void
  ladderA: BlsWageLadder | null
  ladderB: BlsWageLadder | null
  metroLabel: (id: string) => string
  liveSource: string | null
}) {
  if (!job) {
    return <p className="jp-panel jp-muted">Pick a job from search or a chip above.</p>
  }

  const diff =
    ladderA?.median != null && ladderB?.median != null
      ? {
          usd: ladderA.median - ladderB.median,
          pct: Math.round(((ladderA.median - ladderB.median) / ladderB.median) * 100),
        }
      : null

  return (
    <section className="jp-panel">
      <h2 className="jp-panel-title">{job.title}</h2>
      <p className="jp-muted">BLS market wages for this occupation by metro area or U.S. national.</p>

      <div className="jp-metro-row">
        <label className="jp-field-label" htmlFor="jp-metro">
          Area
        </label>
        <select id="jp-metro" className="jp-select" value={metroId} onChange={(e) => onMetro(e.target.value)}>
          {JOHN_PAY_METROS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <button type="button" className="jp-btn-secondary" onClick={() => onCompare(!compare)}>
          {compare ? 'Single city' : 'Compare two cities'}
        </button>
      </div>

      {compare ? (
        <div className="jp-metro-row">
          <label className="jp-field-label" htmlFor="jp-metro-b">
            Compare with
          </label>
          <select id="jp-metro-b" className="jp-select" value={metroB} onChange={(e) => onMetroB(e.target.value)}>
            {JOHN_PAY_METROS.filter((m) => m.id !== metroId).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {liveSource ? <p className="jp-muted jp-source-hint">Wage ladder source: {liveSource.replace('bls-', 'BLS ')}</p> : null}

      <div className={compare ? 'jp-ladder-compare' : ''}>
        {ladderA ? <WageLadder ladder={ladderA} label={metroLabel(metroId)} /> : <p className="jp-muted">No BLS wage data for this selection.</p>}
        {compare && ladderB ? (
          <WageLadder ladder={ladderB} label={metroLabel(metroB)} />
        ) : null}
      </div>

      {compare && diff ? (
        <p className="jp-compare-summary">
          Median in {metroLabel(metroId)} is {formatUsd(diff.usd)} ({diff.pct >= 0 ? '+' : ''}
          {diff.pct}%) vs {metroLabel(metroB)}.
        </p>
      ) : null}

      <p className="jp-muted jp-national-hint">
        U.S. national BLS median: {formatUsd(medianFromSnapshot(job.soc, 'national'))}
      </p>
    </section>
  )
}

function Stat({label, value, large}: {label: string; value: string; large?: boolean}) {
  return (
    <div className="jp-stat">
      <span className="jp-stat-label">{label}</span>
      <span className={large ? 'jp-stat-value jp-stat-value-lg' : 'jp-stat-value'}>{value}</span>
    </div>
  )
}