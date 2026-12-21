'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {
  formatCeoVsWorkerLine,
  formatSalaryCount,
  formatUsd,
  formatUsdShort,
} from '@/components/john-pay/format'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {CompanyRoleDetail} from '@/components/john-pay/CompanyRoleDetail'
import {VsMarketBadge} from '@/components/john-pay/VsMarketBadge'
import {socSixDigits} from '@/lib/john-pay/bls-snapshot'
import type {EmployerRecord, EmployerRole, JohnPayIndex} from '@/lib/john-pay/types'
import {secRatioForEmployer} from '@/lib/john-pay/sec-snapshot'
import {useMemo, useState} from 'react'

const INITIAL_ROLES = 12

function roleKey(r: EmployerRole): string {
  return `${r.soc}::${r.title}`
}

type Props = {
  company: EmployerRecord | null
  employers: JohnPayIndex['employers']
  roleFilter: string
  onRoleFilter: (v: string) => void
  roles: EmployerRecord['roles']
  companyRoleKey: string | null
  onCompanyRoleKey: (key: string | null) => void
  onOpenBlsFromRole?: (jobDetailKey: string) => void
}

export function CompanyPanel({
  company,
  employers,
  roleFilter,
  onRoleFilter,
  roles,
  companyRoleKey,
  onCompanyRoleKey,
  onOpenBlsFromRole,
}: Props) {
  const [compareOpen, setCompareOpen] = useState(false)
  const [compareId, setCompareId] = useState<string | null>(null)
  const [showAllRoles, setShowAllRoles] = useState(false)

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
    return shared.slice(0, 16).map((six) => ({a: aBySoc.get(six)!, b: bBySoc.get(six)!}))
  }, [company, compareCompany])

  if (!company) {
    return null
  }

  const selectedRole =
    companyRoleKey != null
      ? company.roles.find((r) => roleKey(r) === companyRoleKey) ?? null
      : null

  if (selectedRole) {
    return (
      <CompanyRoleDetail
        company={company}
        role={selectedRole}
        onBack={() => onCompanyRoleKey(null)}
        onOpenBlsJob={onOpenBlsFromRole}
      />
    )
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
  const totalRoles = company.roles.length
  const filtering = roleFilter.trim().length > 0
  const visibleRoles =
    filtering || showAllRoles ? roles : roles.slice(0, INITIAL_ROLES)
  const citiesLine = company.topCities.slice(0, 4).map(humanizeLabel).join(', ')

  const compareSummary =
    compareCompany && medianDiff
      ? (() => {
          const abs = formatUsd(Math.abs(medianDiff.usd))
          const pct = `${medianDiff.pct >= 0 ? '+' : ''}${medianDiff.pct}%`
          if (medianDiff.usd > 0) {
            return `${nameA} pays ${abs} (${pct}) more than ${nameB}.`
          }
          if (medianDiff.usd < 0) {
            const bPct = Math.round(
              ((compareCompany!.median - company.median) / company.median) * 100,
            )
            return `${nameB} pays ${abs} (+${bPct}%) more than ${nameA}.`
          }
          return `${nameA} and ${nameB} pay about the same on average.`
        })()
      : null

  return (
    <section className="jp-panel jp-co-panel">
      <header className="jp-co-header">
        <h2 className="jp-panel-title jp-co-title">{nameA}</h2>
        <button
          type="button"
          className="jp-btn-secondary jp-co-compare-btn"
          onClick={() => setCompareOpen((v) => !v)}
          aria-expanded={compareOpen}
        >
          {compareOpen ? 'Done comparing' : 'Compare with another company'}
        </button>
      </header>

      {!compareCompany ? (
        <SourceLine>
          Source: U.S. DOL H-1B filings · corporate &amp; specialty roles, base pay only (no stock or bonuses)
        </SourceLine>
      ) : null}

      {compareOpen ? (
        <div className="jp-co-compare-picker">
          <label className="jp-muted" htmlFor="jp-compare-co">
            Compare with…
          </label>
          <select
            id="jp-compare-co"
            className="jp-select jp-compare-select"
            value={compareId ?? ''}
            onChange={(e) => setCompareId(e.target.value || null)}
          >
            <option value="">Pick a company</option>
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

      {sec && !compareCompany ? (
        <p className="jp-sec-oneline">
          {formatCeoVsWorkerLine(sec.ratioToOne, sec.ceoPay, sec.medianEmployeePay)}
        </p>
      ) : null}

      {compareCompany ? (
        <div className="jp-company-compare">
          <div className="jp-compare-bars">
            <CompanyStatBars label={nameA} employer={company} max={maxMedian} accent />
            <CompanyStatBars label={nameB} employer={compareCompany} max={maxMedian} />
          </div>
          {compareSummary ? <p className="jp-compare-summary jp-compare-pill">{compareSummary}</p> : null}
          <div className="jp-overlap">
            <p className="jp-field-label">Same job titles at both companies</p>
            {overlap.length > 0 ? (
              <ul className="jp-overlap-simple">
                {overlap.map(({a, b}) => {
                  const diffUsd = a.median - b.median
                  const diffPct = b.median > 0 ? Math.round((diffUsd / b.median) * 100) : null
                  return (
                    <li key={`${a.soc}-${b.soc}`} className="jp-overlap-simple-row">
                      <span className="jp-overlap-title">{humanizeLabel(a.title)}</span>
                      <span className="jp-overlap-cols">
                        <span className="jp-tabular">{formatUsd(a.median)}</span>
                        <span className="jp-tabular">{formatUsd(b.median)}</span>
                        {diffPct != null ? (
                          <span
                            className={
                              diffUsd >= 0 ? 'jp-diff-pill jp-diff-up' : 'jp-diff-pill jp-diff-down'
                            }
                          >
                            {diffUsd >= 0 ? '+' : ''}
                            {formatUsdShort(diffUsd)} ({diffPct >= 0 ? '+' : ''}
                            {diffPct}%)
                          </span>
                        ) : null}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="jp-muted">No matching job titles in our data for both companies.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="jp-hero">
          <p className="jp-hero-label">Typical base pay</p>
          <p className="jp-hero-value jp-tabular">{formatUsd(company.median)}</p>
          <p className="jp-hero-sub jp-muted jp-tabular">
            Usual range {formatUsdShort(company.p25)}–{formatUsdShort(company.p75)} ·{' '}
            {formatSalaryCount(company.filings)}
            {citiesLine ? ` · ${citiesLine}` : ''}
          </p>
        </div>
      )}

      <div className="jp-role-filter-wrap">
        <input
          id="jp-role-filter"
          className="jp-input"
          placeholder="Search roles at this company…"
          value={roleFilter}
          onChange={(e) => onRoleFilter(e.target.value)}
          aria-label="Filter job titles"
        />
      </div>

      <ul className="jp-role-list jp-company-role-list">
        {visibleRoles.map((r) => (
          <li key={`${r.soc}-${r.title}`}>
            <button
              type="button"
              className="jp-role-row jp-company-role-row"
              onClick={() => onCompanyRoleKey(roleKey(r))}
            >
              <div className="jp-role-main">
                <h3 className="jp-role-title">{humanizeLabel(r.title)}</h3>
                <p className="jp-muted jp-role-meta">
                  {formatUsdShort(r.min)}–{formatUsdShort(r.max)} · {formatSalaryCount(r.filings)}
                </p>
              </div>
              <div className="jp-role-pay">
                <span className="jp-role-median jp-tabular">{formatUsd(r.median)}</span>
                <VsMarketBadge companyMedian={r.median} soc={r.soc} />
                <span className="jp-result-chevron" aria-hidden>
                  ›
                </span>
              </div>
            </button>
          </li>
        ))}
      </ul>
      {!showAllRoles && !filtering && totalRoles > INITIAL_ROLES ? (
        <button type="button" className="jp-btn-secondary jp-show-all" onClick={() => setShowAllRoles(true)}>
          Show all {totalRoles} roles
        </button>
      ) : null}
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
        {formatUsdShort(employer.p25)}–{formatUsdShort(employer.p75)} · {formatSalaryCount(employer.filings)}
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