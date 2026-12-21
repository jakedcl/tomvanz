'use client'

import {
  formatFederalAgencyLabel,
  formatFederalOccupationLabel,
  formatNycAgencyLabel,
  formatNycJobTitle,
} from '@/components/john-pay/display'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import {SourceLine} from '@/components/john-pay/SourceLine'
import type {FederalPayRow, NycPayrollRow} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

const INITIAL_ROLES = 14

type NycProps = {
  variant: 'nyc'
  agencyKey: string
  rows: NycPayrollRow[]
  fiscalYear: number
  roleFilter: string
  onRoleFilter: (v: string) => void
  onOpenNycRole: (detailKey: string) => void
}

type FederalProps = {
  variant: 'federal'
  agencyKey: string
  rows: FederalPayRow[]
  sourceLabel: string
  roleFilter: string
  onRoleFilter: (v: string) => void
  onOpenFederalRole: (detailKey: string) => void
}

type Props = NycProps | FederalProps

export function AgencyPanel(props: Props) {
  const [showAllRoles, setShowAllRoles] = useState(false)
  const filtering = props.roleFilter.trim().length > 0

  const stats = useMemo(() => {
    let headcount = 0
    let paySum = 0
    let otSum = 0
    let roleCount = 0
    if (props.variant === 'nyc') {
      const rows = props.rows
      roleCount = rows.length
      for (const row of rows) {
        const n = row.headcount
        headcount += n
        const pay = row.avgTotalPay ?? row.avgBaseSalary
        paySum += pay * n
        otSum += (row.avgOvertime ?? 0) * n
      }
    } else {
      const rows = props.rows
      roleCount = rows.length
      for (const row of rows) {
        const n = row.headcount
        headcount += n
        paySum += row.avgSalary * n
      }
    }
    const avgPay = headcount > 0 ? paySum / headcount : 0
    const avgOt = props.variant === 'nyc' && headcount > 0 ? otSum / headcount : 0
    return {headcount, avgPay, avgOt, roleCount}
  }, [props.rows, props.variant])

  const sortedRoles = useMemo((): (NycPayrollRow | FederalPayRow)[] => {
    const q = props.roleFilter.trim().toLowerCase()
    if (props.variant === 'nyc') {
      const list = [...props.rows]
      list.sort((a, b) => {
        const pa = a.avgTotalPay ?? a.avgBaseSalary
        const pb = b.avgTotalPay ?? b.avgBaseSalary
        return pb - pa || a.title.localeCompare(b.title)
      })
      if (!q) return list
      return list.filter(
        (row) =>
          row.title.toLowerCase().includes(q) ||
          formatNycJobTitle(row.title).toLowerCase().includes(q),
      )
    }
    const list = [...props.rows]
    list.sort((a, b) => b.avgSalary - a.avgSalary || a.occupation.localeCompare(b.occupation))
    if (!q) return list
    return list.filter((row) => {
      const occ = formatFederalOccupationLabel(row.occupation)
      return occ.toLowerCase().includes(q) || row.occupation.toLowerCase().includes(q)
    })
  }, [props.rows, props.roleFilter, props.variant])

  const visibleRoles =
    filtering || showAllRoles ? sortedRoles : sortedRoles.slice(0, INITIAL_ROLES)

  const title =
    props.variant === 'nyc'
      ? formatNycAgencyLabel(props.agencyKey)
      : formatFederalAgencyLabel(props.agencyKey)

  const headcountLabel =
    props.variant === 'nyc'
      ? stats.headcount === 1
        ? '1 employee'
        : `${stats.headcount.toLocaleString('en-US')} employees`
      : stats.headcount === 1
        ? '1 worker'
        : `${stats.headcount.toLocaleString('en-US')} workers`

  return (
    <section className="jp-panel jp-co-panel jp-agency-panel">
      <header className="jp-co-header">
        <h2 className="jp-panel-title jp-co-title">{title}</h2>
      </header>

      {props.variant === 'nyc' ? (
        <SourceLine>Source: NYC Open Data payroll · fiscal year {props.fiscalYear}</SourceLine>
      ) : (
        <SourceLine>{props.sourceLabel}</SourceLine>
      )}

      <div className="jp-hero">
        <p className="jp-hero-label">
          {props.variant === 'nyc' ? 'Weighted avg total pay' : 'Weighted avg salary'}
        </p>
        <p className="jp-hero-value jp-tabular">{formatUsd(stats.avgPay)}</p>
        <p className="jp-hero-sub jp-muted jp-tabular">
          {headcountLabel} · {stats.roleCount === 1 ? '1 role' : `${stats.roleCount} roles`}
          {props.variant === 'nyc' && stats.avgOt > 0
            ? ` · avg OT ${formatUsdShort(stats.avgOt)}`
            : ''}
        </p>
      </div>

      <div className="jp-role-filter-wrap">
        <input
          id="jp-agency-role-filter"
          className="jp-input"
          placeholder="Search roles at this agency…"
          value={props.roleFilter}
          onChange={(e) => props.onRoleFilter(e.target.value)}
          aria-label="Filter job titles"
        />
      </div>

      <ul className="jp-role-list jp-agency-role-list">
        {visibleRoles.map((row) => {
          if (props.variant === 'nyc') {
            const r = row as NycPayrollRow
            const total = r.avgTotalPay ?? r.avgBaseSalary
            return (
              <li key={`${r.agency}::${r.title}`}>
                <button
                  type="button"
                  className="jp-role-row jp-agency-role-row"
                  onClick={() => props.onOpenNycRole(`${r.agency}::${r.title}`)}
                >
                  <div className="jp-role-main">
                    <h3 className="jp-role-title">{formatNycJobTitle(r.title)}</h3>
                    <p className="jp-muted jp-role-meta">
                      {formatUsdShort(r.avgBaseSalary)} base
                      {r.avgOvertime != null && r.avgOvertime > 0
                        ? ` · ${formatUsdShort(r.avgOvertime)} OT`
                        : ''}{' '}
                      · {r.headcount === 1 ? '1 employee' : `${r.headcount.toLocaleString('en-US')} employees`}
                    </p>
                  </div>
                  <div className="jp-role-pay">
                    <span className="jp-role-median jp-tabular">{formatUsd(total)}</span>
                    <span className="jp-result-chevron" aria-hidden>
                      ›
                    </span>
                  </div>
                </button>
              </li>
            )
          }
          const r = row as FederalPayRow
          return (
            <li key={r.key}>
              <button
                type="button"
                className="jp-role-row jp-agency-role-row"
                onClick={() => props.onOpenFederalRole(r.key)}
              >
                <div className="jp-role-main">
                  <h3 className="jp-role-title">{formatFederalOccupationLabel(r.occupation)}</h3>
                  <p className="jp-muted jp-role-meta">
                    {r.headcount === 1 ? '1 worker' : `${r.headcount.toLocaleString('en-US')} workers`}
                  </p>
                </div>
                <div className="jp-role-pay">
                  <span className="jp-role-median jp-tabular">{formatUsd(r.avgSalary)}</span>
                  <span className="jp-result-chevron" aria-hidden>
                    ›
                  </span>
                </div>
              </button>
            </li>
          )
        })}
      </ul>

      {!showAllRoles && !filtering && sortedRoles.length > INITIAL_ROLES ? (
        <button type="button" className="jp-btn-secondary jp-show-all" onClick={() => setShowAllRoles(true)}>
          Show all {sortedRoles.length} roles
        </button>
      ) : null}

      {sortedRoles.length === 0 ? (
        <p className="jp-muted">No roles match this filter.</p>
      ) : null}
    </section>
  )
}