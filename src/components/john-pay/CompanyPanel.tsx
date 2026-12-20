'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import {VsMarketBadge} from '@/components/john-pay/VsMarketBadge'
import {socSixDigits} from '@/lib/john-pay/bls-snapshot'
import type {EmployerRecord, EmployerRole, JohnPayIndex} from '@/lib/john-pay/types'
import {secRatioForEmployer} from '@/lib/john-pay/sec-snapshot'
import {useMemo, useState} from 'react'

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
    const aBySoc = strongestRolePerSoc(company.roles)
    const bBySoc = strongestRolePerSoc(compareCompany.roles)
    const shared = [...aBySoc.keys()].filter((six) => bBySoc.has(six))
    shared.sort(
      (x, y) =>
        bBySoc.get(y)!.filings +
        aBySoc.get(y)!.filings -
        (bBySoc.get(x)!.filings + aBySoc.get(x)!.filings),
    )
    return shared.slice(0, 24).map((six) => ({a: aBySoc.get(six)!, b: bBySoc.get(six)!}))
  }, [company, compareCompany])

  if (!company) {
    return <p className="jp-panel jp-muted">Pick a company from search, the leaderboard, or a chip above.</p>
  }

  const nameA = humanizeLabel(company.name)
  const nameB = compareCompany ? humanizeLabel(compareCompany.name) : ''

  const medianDiff =
    compareCompany && compareCompany.median > 0
      ? {
          usd: company.median - compareCompany.median,
          pct: Math.round(((company.median - compareCompany.median) / compareCompany.median) * 100),
        }
      : null

  const maxMedian = Math.max(company.median, compareCompany?.median ?? 0, 1)

  return (
    <section className="jp-panel jp-co-panel">
      <header className="jp-co-header">
        <h2 className="jp-panel-title jp-co-title">{nameA}</h2>
        <button
          type="button"
          className="jp-btn-secondary jp-co-compare-btn"
          onClick={() => setCompareOpen((v) => !v)}
        >
          {compareOpen ? 'Hide compare' : 'Compare'}
        </button>
      </header>

      {compareOpen ? (
        <div className="jp-co-compare-picker">
          <label className="jp-sr-only" htmlFor="jp-compare-co">
            Compare with
          </label>
          <select
            id="jp-compare-co"
            className="jp-select jp-compare-select"
            value={compareId ?? ''}
            onChange={(e) => setCompareId(e.target.value || null)}
          >
            <option value="">Choose another company…</option>
            {employers
              .filter((e) => e.id !== company.id)
              .slice(0, 200)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {humanizeLabel(e.name)}
                </option>
              ))}
          </select>
        </div>
      ) : null}

      {sec ? (
        <div className="jp-sec-card">
          <div className="jp-sec-card-head">
            <p className="jp-sec-title">CEO vs. median employee</p>
            <span className="jp-sec-ratio-badge">{sec.ratioToOne.toLocaleString('en-US')}:1</span>
          </div>
          <p className="jp-sec-stats jp-tabular">
            CEO {formatUsd(sec.ceoPay)} · Median employee {formatUsd(sec.medianEmployeePay)}
          </p>
          <p className="jp-muted">
            {sec.filingYear} SEC DEF 14A ·{' '}
            <a href={sec.filingUrl} target="_blank" rel="noreferrer">
              Proxy filing
            </a>
          </p>
        </div>
      ) : null}

      {compareCompany ? (
        <div className="jp-company-compare">
          <div className="jp-compare-bars">
            <CompanyStatBars label={nameA} employer={company} max={maxMedian} accent />
            <CompanyStatBars label={nameB} employer={compareCompany} max={maxMedian} />
          </div>
          {medianDiff ? (
            <p className="jp-compare-summary jp-compare-pill">
              <span>
                {nameA} vs {nameB}:
              </span>
              <strong className="jp-tabular">
                {formatUsd(medianDiff.usd)} ({medianDiff.pct >= 0 ? '+' : ''}
                {medianDiff.pct}%)
              </strong>
              <span className="jp-muted"> median base</span>
            </p>
          ) : null}
          <div className="jp-overlap">
            <p className="jp-field-label">Overlapping roles</p>
            {overlap.length > 0 ? (
              <div className="jp-overlap-table-wrap">
                <table className="jp-overlap-table">
                  <thead>
                    <tr>
                      <th scope="col">Role</th>
                      <th scope="col">{nameA}</th>
                      <th scope="col">{nameB}</th>
                      <th scope="col">Diff</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overlap.map(({a, b}) => {
                      const diffUsd = a.median - b.median
                      const diffPct = b.median > 0 ? Math.round((diffUsd / b.median) * 100) : null
                      return (
                        <tr key={`${a.soc}-${b.soc}`}>
                          <td>
                            <span className="jp-overlap-title">{humanizeLabel(a.title)}</span>
                            <span className="jp-muted jp-overlap-soc">{a.soc}</span>
                          </td>
                          <td className="jp-tabular">{formatUsd(a.median)}</td>
                          <td className="jp-tabular">{formatUsd(b.median)}</td>
                          <td>
                            {diffPct != null ? (
                              <span
                                className={
                                  diffUsd >= 0 ? 'jp-diff-pill jp-diff-up' : 'jp-diff-pill jp-diff-down'
                                }
                              >
                                {diffUsd >= 0 ? '+' : ''}
                                {formatUsd(diffUsd)} ({diffPct >= 0 ? '+' : ''}
                                {diffPct}%)
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="jp-muted">No shared occupation codes between these companies in our H-1B sample.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="jp-stat-grid jp-stat-grid-co">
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

      <div className="jp-role-filter-wrap">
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
      </div>

      <ul className="jp-role-list">
        {roles.map((r) => (
          <li key={`${r.soc}-${r.title}`} className="jp-role-row">
            <div className="jp-role-main">
              <h3 className="jp-role-title">{humanizeLabel(r.title)}</h3>
              <p className="jp-muted jp-role-meta">
                {r.filings} filings · {formatUsdShort(r.min)} – {formatUsdShort(r.max)}
                {r.sampleCities.length ? ` · ${r.sampleCities.map(humanizeLabel).join(', ')}` : ''}
              </p>
            </div>
            <div className="jp-role-pay">
              <span className="jp-role-median jp-tabular">{formatUsd(r.median)}</span>
              <VsMarketBadge companyMedian={r.median} soc={r.soc} />
            </div>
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
      <p className="jp-stat-value jp-stat-value-lg jp-tabular">{formatUsd(employer.median)}</p>
      <span className="jp-bar-track">
        <span
          className={accent ? 'jp-bar-fill jp-bar-fill-accent' : 'jp-bar-fill'}
          style={{width: `${Math.max(6, medPct)}%`}}
        />
      </span>
      <p className="jp-muted jp-tabular">
        {formatUsdShort(employer.p25)} – {formatUsdShort(employer.p75)} · {employer.filings.toLocaleString('en-US')}{' '}
        filings
      </p>
    </div>
  )
}

function strongestRolePerSoc(roles: EmployerRole[]) {
  const map = new Map<string, EmployerRole>()
  for (const r of roles) {
    const six = socSixDigits(r.soc)
    const prev = map.get(six)
    if (!prev || r.filings > prev.filings) map.set(six, r)
  }
  return map
}

function Stat({label, value, large}: {label: string; value: string; large?: boolean}) {
  return (
    <div className="jp-stat">
      <span className="jp-stat-label">{label}</span>
      <span className={`jp-stat-value jp-tabular${large ? ' jp-stat-value-lg' : ''}`}>{value}</span>
    </div>
  )
}