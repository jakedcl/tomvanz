'use client'

import {humanizeLabel, roleMatchKey} from '@/components/john-pay/display'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import {VsMarketBadge} from '@/components/john-pay/VsMarketBadge'
import type {EmployerRecord, JohnPayIndex} from '@/lib/john-pay/types'
import {secRatioForEmployer} from '@/lib/john-pay/sec-snapshot'
import {useMemo, useState} from 'react'

function displayLabelFixed(name: string) {
  return humanizeLabel(name)
}

type Props = {
  company: EmployerRecord | null
  employers: JohnPayIndex['employers']
  roleFilter: string
  onRoleFilter: (v: string) => void
  roles: EmployerRecord['roles']
}

export function CompanyPanel({company, employers, roleFilter, onRoleFilter, roles}: Props) {
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareId, setCompareId] = useState<string | null>(null)

  const compareCompany = useMemo(
    () => (compareId ? employers.find((e) => e.id === compareId) ?? null : null),
    [compareId, employers],
  )

  const sec = company ? secRatioForEmployer(company.id) : null

  const overlap = useMemo(() => {
    if (!company || !compareCompany) return []
    const byKey = new Map(compareCompany.roles.map((r) => [roleMatchKey(r.soc, r.title), r]))
    return company.roles
      .map((a) => {
        const b = byKey.get(roleMatchKey(a.soc, a.title))
        return b ? {a, b} : null
      })
      .filter((x): x is {a: EmployerRecord['roles'][0]; b: EmployerRecord['roles'][0]} => x != null)
      .slice(0, 20)
  }, [company, compareCompany])

  if (!company) {
    return <p className="jp-panel jp-muted">Pick a company from search, the leaderboard, or a chip above.</p>
  }

  const medianDiff =
    compareCompany && compareCompany.median > 0
      ? {
          usd: company.median - compareCompany.median,
          pct: Math.round(((company.median - compareCompany.median) / compareCompany.median) * 100),
        }
      : null

  const maxMedian = Math.max(company.median, compareCompany?.median ?? 0, 1)

  return (
    <section className="jp-panel">
      <h2 className="jp-panel-title">{displayLabelFixed(company.name)}</h2>

      {sec ? (
        <div className="jp-sec-card">
          <p className="jp-sec-title">CEO vs. median employee (SEC proxy)</p>
          <p className="jp-sec-stats">
            CEO {formatUsd(sec.ceoPay)} · Median employee {formatUsd(sec.medianEmployeePay)} ·{' '}
            <strong>{sec.ratioToOne.toLocaleString('en-US')}:1</strong>
          </p>
          <p className="jp-muted">
            {sec.filingYear} DEF 14A ·{' '}
            <a href={sec.filingUrl} target="_blank" rel="noreferrer">
              SEC filing
            </a>
          </p>
        </div>
      ) : null}

      <div className="jp-metro-row">
        <button type="button" className="jp-btn-secondary" onClick={() => setCompareOpen((v) => !v)}>
          {compareOpen ? 'Hide company compare' : 'Compare with another company'}
        </button>
        {compareOpen ? (
          <select
            className="jp-select jp-compare-select"
            value={compareId ?? ''}
            onChange={(e) => setCompareId(e.target.value || null)}
          >
            <option value="">Choose company…</option>
            {employers
              .filter((e) => e.id !== company.id)
              .slice(0, 200)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {displayLabelFixed(e.name)}
                </option>
              ))}
          </select>
        ) : null}
      </div>

      {compareCompany ? (
        <div className="jp-company-compare">
          <CompanyStatBars
            label={displayLabelFixed(company.name)}
            employer={company}
            max={maxMedian}
            accent
          />
          <CompanyStatBars label={displayLabelFixed(compareCompany.name)} employer={compareCompany} max={maxMedian} />
          {medianDiff ? (
            <p className="jp-compare-summary">
              {displayLabelFixed(company.name)} median is {formatUsd(medianDiff.usd)} ({medianDiff.pct >= 0 ? '+' : ''}
              {medianDiff.pct}%) vs {displayLabelFixed(compareCompany.name)}.
            </p>
          ) : null}
          {overlap.length > 0 ? (
            <div className="jp-overlap">
              <p className="jp-field-label">Overlapping roles (same title &amp; SOC)</p>
              <ul className="jp-overlap-list">
                {overlap.map(({a, b}) => (
                  <li key={`${a.soc}-${a.title}`}>
                    <span className="jp-overlap-title">{humanizeLabel(a.title)}</span>
                    <span>
                      {formatUsd(a.median)} vs {formatUsd(b.median)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="jp-stat-grid">
          <Stat label="Median base salary" value={formatUsd(company.median)} large />
          <Stat
            label="Typical range (25th–75th)"
            value={`${formatUsdShort(company.p25)} – ${formatUsdShort(company.p75)}`}
          />
          <Stat label="Certified filings" value={company.filings.toLocaleString('en-US')} />
          <Stat
            label="Top cities"
            value={company.topCities.slice(0, 4).map(humanizeLabel).join(' · ') || '—'}
          />
        </div>
      )}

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
              <h3 className="jp-role-title">{humanizeLabel(r.title)}</h3>
              <VsMarketBadge companyMedian={r.median} soc={r.soc} />
            </div>
            <p className="jp-muted jp-role-meta">
              {r.filings} filings · {formatUsdShort(r.min)} – {formatUsdShort(r.max)} disclosed · median{' '}
              {formatUsd(r.median)}
              {r.sampleCities.length ? ` · ${r.sampleCities.map(humanizeLabel).join(', ')}` : ''}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function CompanyStatBars({
  label,
  employer,
  max,
  accent,
}: {
  label: string
  employer: EmployerRecord
  max: number
  accent?: boolean
}) {
  const medPct = Math.round((employer.median / max) * 100)
  return (
    <div className="jp-co-compare-col">
      <p className="jp-ladder-caption">{label}</p>
      <p className="jp-stat-value jp-stat-value-lg">{formatUsd(employer.median)}</p>
      <span className="jp-bar-track">
        <span
          className={accent ? 'jp-bar-fill jp-bar-fill-accent' : 'jp-bar-fill'}
          style={{width: `${Math.max(6, medPct)}%`}}
        />
      </span>
      <p className="jp-muted">
        {formatUsdShort(employer.p25)} – {formatUsdShort(employer.p75)} · {employer.filings} filings
      </p>
    </div>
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