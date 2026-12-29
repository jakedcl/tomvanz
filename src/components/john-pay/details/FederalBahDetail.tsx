'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {FederalBahGradeRow, FederalBahMhaTable} from '@/lib/john-pay/types'

export function FederalBahDetail({
  mhaTable,
  gradeRow,
  militaryBaseByGrade,
}: {
  mhaTable?: FederalBahMhaTable | null
  gradeRow?: FederalBahGradeRow | null
  militaryBaseByGrade?: Record<string, number>
}) {
  const title = mhaTable
    ? `2026 Military BAH · ${mhaTable.label}`
    : gradeRow
      ? `BAH ${gradeRow.grade} · ${gradeRow.label}`
      : 'Military BAH'
  const sourceUrl = mhaTable?.sourceUrl ?? gradeRow?.sourceUrl ?? ''

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{title}</h2>
      <p className="jp-muted">
        Tax-free monthly housing allowance (BAH). DTMO-derived rates — not taxable income.
      </p>
      <SourceLine>
        {mhaTable?.sourceLabel ?? gradeRow?.sourceLabel ?? '2026 Military BAH (DTMO-derived)'} (
        <a href={sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official CSV
        </a>
        )
      </SourceLine>
      {gradeRow ? (
        <div className="jp-stat-grid">
          <div className="jp-stat">
            <div className="jp-stat-label">Monthly (with dependents)</div>
            <div className="jp-stat-value">{formatUsd(gradeRow.payMonthlyWith)}</div>
          </div>
          {gradeRow.payMonthlyWithout != null ? (
            <div className="jp-stat">
              <div className="jp-stat-label">Monthly (without dependents)</div>
              <div className="jp-stat-value">{formatUsd(gradeRow.payMonthlyWithout)}</div>
            </div>
          ) : null}
          <div className="jp-stat">
            <div className="jp-stat-label">Annualized (with deps, ×12)</div>
            <div className="jp-stat-value">{formatUsd(gradeRow.payAnnualWith)}</div>
          </div>
        </div>
      ) : null}
      {gradeRow && militaryBaseByGrade?.[gradeRow.grade] ? (
        <div className="jp-stat-grid" style={{marginTop: '1rem'}}>
          <div className="jp-stat">
            <div className="jp-stat-label">Est. total comp (this duty station)</div>
            <div className="jp-stat-value">
              {formatUsd((militaryBaseByGrade[gradeRow.grade] ?? 0) + gradeRow.payAnnualWith)}
            </div>
            <p className="jp-muted">
              Mid-career taxable base {formatUsd(militaryBaseByGrade[gradeRow.grade] ?? 0)}/yr + tax-free
              BAH {formatUsd(gradeRow.payAnnualWith)}/yr ({gradeRow.grade}, with dependents)
            </p>
          </div>
        </div>
      ) : null}
      {mhaTable ? (
        <div className="jp-agency-role-list" style={{marginTop: '1rem'}}>
          <p className="jp-muted">Selected grades (monthly, with dependents):</p>
          <ul className="jp-result-list">
            {['E-4', 'E-5', 'E-6', 'O-2', 'O-3', 'O-4'].map((g) => {
              const monthly = mhaTable.withDependents[g]
              if (!monthly) return null
              return (
                <li key={g} className="jp-agency-role-row">
                  <span>{g}</span>
                  <span>
                    {formatUsd(monthly)}/mo · {formatUsd(monthly * 12)}/yr
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
      {mhaTable && militaryBaseByGrade ? (
        <div className="jp-stat-grid" style={{marginTop: '1rem'}}>
          {['E-5', 'O-3'].map((g) => {
            const bahMo = mhaTable.withDependents[g]
            const baseAnnual = militaryBaseByGrade[g]
            if (!bahMo || !baseAnnual) return null
            return (
              <div key={g} className="jp-stat">
                <div className="jp-stat-label">{g} est. total comp (this MHA)</div>
                <div className="jp-stat-value">{formatUsd(baseAnnual + bahMo * 12)}</div>
                <p className="jp-muted">
                  Base {formatUsd(baseAnnual)} + BAH {formatUsd(bahMo)}/mo
                </p>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
