'use client'

import {loadIrsZipFull} from '@/lib/john-pay/irs-zip-full-cache'
import {useEffect, useState} from 'react'
import {
  formatFederalAgencyLabel,
  formatFederalOccupationLabel,
  formatNjJobTitle,
  formatNycAgencyLabel,
  formatNycJobTitle,
} from '@/components/john-pay/display'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import type {
  FederalBahGradeRow,
  FederalBahMhaTable,
  FederalCongressRow,
  FederalJudgeRow,
  FederalPayRow,
  FederalUspsRow,
  IrsZipIncomeRow,
  NonprofitPayRow,
  NycPayrollRow,
  NyStateSalaryScheduleRow,
  PrevailingWageRow,
  RegionalPayrollRow,
  SecCompanyMetrics,
  SecExecPayRow,
  SportsContractRow,
  UnionScaleRow,
  CmsOpenPaymentRow,
  HealthcareOewsRow,
  SchoolEducatorPayRow,
  CollegeScorecardRow,
  NycCampaignFinanceRow,
  FecCandidateFinanceRow,
  FederalContractAwardRow,
  FederalContractRecipientRow,
  NycCityContractRow,
} from '@/lib/john-pay/types'

export function NycPayrollDetail({
  row,
  fiscalYear,
  sourceUrl,
}: {
  row: NycPayrollRow
  fiscalYear: number
  sourceUrl: string
}) {
  const showTotal = row.avgTotalPay ?? row.avgBaseSalary

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{formatNycJobTitle(row.title)}</h2>
      <p className="jp-muted">{formatNycAgencyLabel(row.agency)}</p>
      <SourceLine>
        NYC Open Data citywide payroll · fiscal year {fiscalYear} · active full-time employees (
        <a href={sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official dataset
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Avg total pay</div>
          <div className="jp-stat-value">{formatUsd(showTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Headcount</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Avg base salary</div>
          <div className="jp-stat-value">{formatUsd(row.avgBaseSalary)}</div>
        </div>
        {row.avgOvertime != null && row.avgOvertime > 0 ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Avg overtime</div>
            <div className="jp-stat-value">{formatUsd(row.avgOvertime)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function FederalPayDetail({row, sourceLabel}: {row: FederalPayRow; sourceLabel: string}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{formatFederalOccupationLabel(row.occupation)}</h2>
      <p className="jp-muted">{formatFederalAgencyLabel(row.agency)}</p>
      <SourceLine>{sourceLabel}</SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Avg salary</div>
          <div className="jp-stat-value">{formatUsd(row.avgSalary)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Employees (FedScope)</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
      </div>
    </div>
  )
}

export function NonprofitDetail({row, sourceApi}: {row: NonprofitPayRow; sourceApi: string}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      {row.city && row.state ? <p className="jp-muted">{`${row.city}, ${row.state}`}</p> : null}
      <SourceLine>
        ProPublica Nonprofit Explorer · IRS Form 990 filing FY{row.filingYear ?? '—'} (
        <a href={sourceApi} className="jp-link" target="_blank" rel="noreferrer">
          API
        </a>
        {row.pdfUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={row.pdfUrl} className="jp-link" target="_blank" rel="noreferrer">
              PDF
            </a>
          </>
        ) : null}
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.compnsatncurrofcr != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">{row.officerCompLabel}</div>
            <div className="jp-stat-value">{formatUsd(row.compnsatncurrofcr)}</div>
          </div>
        ) : null}
        {row.totrevenue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total revenue</div>
            <div className="jp-stat-value">{formatUsdShort(row.totrevenue)}</div>
          </div>
        ) : null}
        {row.totfuncexpns != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total expenses</div>
            <div className="jp-stat-value">{formatUsdShort(row.totfuncexpns)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function RegionalPayrollDetail({
  row,
  sourceLine,
  formatTitle,
  njTitle,
}: {
  row: RegionalPayrollRow
  sourceLine: string
  formatTitle?: (title: string) => string
  njTitle?: boolean
}) {
  const title = formatTitle
    ? formatTitle(row.title)
    : njTitle
      ? formatNjJobTitle(row.title)
      : formatNycJobTitle(row.title)
  const showTotal = row.avgTotalPay ?? row.avgBaseSalary

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{title}</h2>
      <p className="jp-muted">{row.agency}</p>
      <SourceLine>{sourceLine}</SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Avg total pay</div>
          <div className="jp-stat-value">{formatUsd(showTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Headcount</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Avg base pay</div>
          <div className="jp-stat-value">{formatUsd(row.avgBaseSalary)}</div>
        </div>
        {row.avgOvertime != null && row.avgOvertime > 0 ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Avg overtime</div>
            <div className="jp-stat-value">{formatUsd(row.avgOvertime)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function PrevailingWageDetail({
  row,
  sourceUrl,
}: {
  row: PrevailingWageRow
  sourceUrl: string
}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.trade}</h2>
      <p className="jp-muted">{row.scheduleLabel}</p>
      <SourceLine>
        NYC Comptroller prevailing wage schedule · {row.effectiveLabel} (
        <a href={row.sourceUrl ?? sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official PDF
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Hourly base wage</div>
          <div className="jp-stat-value">{formatUsd(row.hourlyBase)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Hourly supplemental benefits</div>
          <div className="jp-stat-value">{formatUsd(row.hourlySupplement)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Total hourly package</div>
          <div className="jp-stat-value">{formatUsd(row.hourlyTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Annualized (2,080 hr FTE)</div>
          <div className="jp-stat-value">{formatUsd(row.annualFte2080)}</div>
        </div>
      </div>
    </div>
  )
}

export function NyStateScheduleDetail({row}: {row: NyStateSalaryScheduleRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.title}</h2>
      <p className="jp-muted">{row.bargainingUnit}</p>
      <SourceLine>
        {row.scheduleLabel} · effective {row.effectiveDate} · {row.locationBand} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official schedule
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.step1Pay != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Step 1</div>
            <div className="jp-stat-value">{formatUsd(row.step1Pay)}</div>
          </div>
        ) : null}
        {row.jobRatePay != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Job rate (top step)</div>
            <div className="jp-stat-value">{formatUsd(row.jobRatePay)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function FederalCongressDetail({row}: {row: FederalCongressRow}) {
  const annual = row.payAnnual ?? row.payAnnualizedQtr
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      {row.subtitle ? <p className="jp-muted">{row.subtitle}</p> : null}
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official source
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {annual != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">
              {row.payAnnualizedQtr != null && !row.payAnnual ? 'Annualized (Q3 2026 × 4)' : 'Annual pay'}
            </div>
            <div className="jp-stat-value">{formatUsd(annual)}</div>
          </div>
        ) : null}
        {row.payQuarterly != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Typical Q3 2026 disbursement</div>
            <div className="jp-stat-value">{formatUsd(row.payQuarterly)}</div>
          </div>
        ) : null}
        {row.headcount != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Headcount</div>
            <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
          </div>
        ) : null}
        {row.disbursementCount != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Q3 disbursements in sample</div>
            <div className="jp-stat-value">{row.disbursementCount.toLocaleString()}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function FederalJudgeDetail({row}: {row: FederalJudgeRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      {row.subtitle ? <p className="jp-muted">{row.subtitle}</p> : null}
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          AOUSC judicial compensation
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Annual salary</div>
          <div className="jp-stat-value">{formatUsd(row.payAnnual)}</div>
        </div>
      </div>
    </div>
  )
}

export function FederalUspsDetail({row}: {row: FederalUspsRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      <p className="jp-muted">{row.subtitle}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official pay scale
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Starting step pay</div>
          <div className="jp-stat-value">{formatUsd(row.payStart)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Mid-scale pay</div>
          <div className="jp-stat-value">{formatUsd(row.payMid)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Top step pay</div>
          <div className="jp-stat-value">{formatUsd(row.payTop)}</div>
        </div>
      </div>
      {row.hourlyNotes ? <p className="jp-muted">{row.hourlyNotes}</p> : null}
    </div>
  )
}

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

export function FederalMilitaryBasePayDetail({
  row,
  bahCompanion,
}: {
  row: import('@/lib/john-pay/types').FederalMilitaryBasePayRow
  bahCompanion?: {monthly: number; label: string} | null
}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.role}</h2>
      <p className="jp-muted">{row.subtitle}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          DFAS basic pay chart
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Starting (&lt;2 yr) monthly</div>
          <div className="jp-stat-value">{formatUsd(row.payStartMonthly)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Mid-career monthly</div>
          <div className="jp-stat-value">{formatUsd(row.payMidMonthly)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Top longevity monthly</div>
          <div className="jp-stat-value">{formatUsd(row.payTopMonthly)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Top longevity annual</div>
          <div className="jp-stat-value">{formatUsd(row.payTopAnnual)}</div>
        </div>
      </div>
      {bahCompanion ? (
        <div className="jp-stat-grid" style={{marginTop: '1rem'}}>
          <div className="jp-stat">
            <div className="jp-stat-label">Est. total comp ({bahCompanion.label})</div>
            <div className="jp-stat-value">
              {formatUsd(row.payMidAnnual + bahCompanion.monthly * 12)}
            </div>
            <p className="jp-muted">
              Mid-career taxable base {formatUsd(row.payMidAnnual)}/yr + tax-free BAH{' '}
              {formatUsd(bahCompanion.monthly)}/mo (with dependents)
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function ZipIncomeDetail({
  row,
  sourceUrl,
  publicPath,
}: {
  row: IrsZipIncomeRow
  sourceUrl: string
  publicPath: string
}) {
  const hasBrackets = Boolean(row.brackets?.length)
  const [full, setFull] = useState<IrsZipIncomeRow | null>(hasBrackets ? row : null)

  useEffect(() => {
    if (hasBrackets) return
    let cancelled = false
    loadIrsZipFull(publicPath)
      .then((map) => {
        if (!cancelled) setFull(map.get(row.id) ?? row)
      })
      .catch(() => {
        if (!cancelled) setFull(row)
      })
    return () => {
      cancelled = true
    }
  }, [hasBrackets, publicPath, row])

  const display = hasBrackets ? row : (full ?? row)

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">
        {display.zip} · {display.areaLabel}
      </h2>
      <p className="jp-muted">
        {display.state} · IRS Statistics of Income · Tax Year 2023
      </p>
      <SourceLine>
        IRS SOI ZIP code AGI data (
        <a href={sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          23zpallagi.csv
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Total returns</div>
          <div className="jp-stat-value">{display.totalReturns.toLocaleString()}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Average AGI</div>
          <div className="jp-stat-value">{formatUsd(display.avgAgi)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Average wages & salaries</div>
          <div className="jp-stat-value">{formatUsd(display.avgWages)}</div>
        </div>
        {display.medianRent != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Median gross rent (ACS 2024)</div>
            <div className="jp-stat-value">{formatUsd(display.medianRent)}/mo</div>
          </div>
        ) : null}
        {display.medianHomeValue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Median home value (ACS 2024)</div>
            <div className="jp-stat-value">{formatUsd(display.medianHomeValue)}</div>
          </div>
        ) : null}
        {display.rentToIncome != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Rent-to-income (median rent ÷ monthly AGI)</div>
            <div className="jp-stat-value">{(display.rentToIncome * 100).toFixed(0)}%</div>
          </div>
        ) : null}
        {display.share200kPlus != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Share at $200k+ wages (top bracket proxy)</div>
            <div className="jp-stat-value">{(display.share200kPlus * 100).toFixed(1)}%</div>
          </div>
        ) : null}
        <div className="jp-stat">
          <div className="jp-stat-label">Share in top AGI bracket ($100k+)</div>
          <div className="jp-stat-value">{(display.share100kPlus * 100).toFixed(1)}%</div>
        </div>
      </div>
      <div className="jp-agency-role-list" style={{marginTop: '1.25rem'}}>
        <p className="jp-muted">AGI bracket distribution (IRS SOI stubs)</p>
        <ul className="jp-result-list">
          {(display.brackets ?? [])
            .slice()
            .sort((a, b) => a.stub - b.stub)
            .map((b) => (
              <li key={b.stub} className="jp-agency-role-row">
                <span className="jp-agency-role-label">{b.label}</span>
                <span className="jp-agency-role-meta">
                  {b.returns.toLocaleString()} returns
                  {' · '}
                  avg {formatUsd(b.avgAgi)}
                </span>
              </li>
            ))}
        </ul>
      </div>
    </div>
  )
}

export function SecExecPayDetail({row}: {row: SecExecPayRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.companyName}</h2>
      <p className="jp-muted">{row.role}</p>
      <SourceLine>
        SEC executive compensation · {row.fiscalYearLabel} (
        <a href={row.edgarUrl} className="jp-link" target="_blank" rel="noreferrer">
          EDGAR filing
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Total compensation</div>
          <div className="jp-stat-value">{formatUsd(row.totalComp)}</div>
        </div>
        {row.fiscalYearEnd ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Fiscal year end</div>
            <div className="jp-stat-value">{row.fiscalYearEnd}</div>
          </div>
        ) : null}
        <div className="jp-stat">
          <div className="jp-stat-label">CIK</div>
          <div className="jp-stat-value">{row.cik}</div>
        </div>
      </div>
    </div>
  )
}

export function UnionScaleDetail({row}: {row: UnionScaleRow}) {
  const hourly = row.hourlyTotal ?? row.hourlyBase
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.title}</h2>
      <p className="jp-muted">{row.union}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official source
        </a>
        )
      </SourceLine>
      {row.notes ? <p className="jp-muted jp-panel-note">{row.notes}</p> : null}
      <div className="jp-stat-grid">
        {hourly != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Hourly base / total</div>
            <div className="jp-stat-value">{formatUsd(hourly)}</div>
          </div>
        ) : null}
        {row.annualPay != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Annualized</div>
            <div className="jp-stat-value">{formatUsd(row.annualPay)}</div>
          </div>
        ) : null}
        {row.totalPackageAnnual != null && row.totalPackageAnnual !== row.annualPay ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total package (annual)</div>
            <div className="jp-stat-value">{formatUsd(row.totalPackageAnnual)}</div>
          </div>
        ) : null}
        {row.stepLabel ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Step</div>
            <div className="jp-stat-value">{row.stepLabel}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function NjPrevailingWageDetail({
  row,
  sourceUrl,
}: {
  row: PrevailingWageRow
  sourceUrl: string
}) {
  return <PrevailingWageDetail row={row} sourceUrl={row.sourceUrl ?? sourceUrl} />
}

export function SportsContractDetail({row}: {row: SportsContractRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.playerName}</h2>
      <p className="jp-muted">
        {row.league} · {row.team}
        {row.position ? ` · ${row.position}` : ''}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          dataset
        </a>
        {row.detailUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={row.detailUrl} className="jp-link" target="_blank" rel="noreferrer">
              player page
            </a>
          </>
        ) : null}
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Annual salary / APY</div>
          <div className="jp-stat-value">{formatUsd(row.annualSalary)}</div>
        </div>
        {row.totalValue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Total contract value</div>
            <div className="jp-stat-value">{formatUsd(row.totalValue)}</div>
          </div>
        ) : null}
        {row.guaranteed != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Guaranteed</div>
            <div className="jp-stat-value">{formatUsd(row.guaranteed)}</div>
          </div>
        ) : null}
        {row.yearSigned != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Year signed</div>
            <div className="jp-stat-value">{row.yearSigned}</div>
          </div>
        ) : null}
        {row.contractYears != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Contract length</div>
            <div className="jp-stat-value">
              {row.contractYears} {row.contractYears === 1 ? 'year' : 'years'}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function SecCompanyDetail({metrics}: {metrics: SecCompanyMetrics}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{metrics.label}</h2>
      <SourceLine>
        {metrics.source}
        {metrics.filingYear ? ` · FY${metrics.filingYear}` : ''}
      </SourceLine>
      <div className="jp-stat-grid">
        {metrics.revPerEmp != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Revenue per employee</div>
            <div className="jp-stat-value">{formatUsd(metrics.revPerEmp)}</div>
          </div>
        ) : null}
        {metrics.profitPerEmp != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Net income per employee</div>
            <div className="jp-stat-value">{formatUsd(metrics.profitPerEmp)}</div>
          </div>
        ) : null}
        {metrics.employees != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Employees reported</div>
            <div className="jp-stat-value">{metrics.employees.toLocaleString()}</div>
          </div>
        ) : null}
        {metrics.revenue != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Revenue</div>
            <div className="jp-stat-value">{formatUsdShort(metrics.revenue)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function CmsOpenPaymentDetail({row}: {row: CmsOpenPaymentRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      <p className="jp-muted">
        {row.recipientType}
        {row.specialty ? ` · ${row.specialty}` : ''}
        {row.city || row.state ? ` · ${[row.city, row.state].filter(Boolean).join(', ')}` : ''}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          CMS Open Payments
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Total payments (program year {row.programYear})</div>
          <div className="jp-stat-value">{formatUsd(row.totalPayments)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Payment records aggregated</div>
          <div className="jp-stat-value">{row.paymentCount.toLocaleString()}</div>
        </div>
        {row.manufacturerSample ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Sample reporting company</div>
            <div className="jp-stat-value jp-stat-value-sm">{row.manufacturerSample}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function HealthcareOewsDetail({row}: {row: HealthcareOewsRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.title}</h2>
      <p className="jp-muted">SOC {row.soc} · BLS OEWS {row.programYear}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official source
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.nycMedian != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">NY metro median annual wage</div>
            <div className="jp-stat-value">{formatUsd(row.nycMedian)}</div>
          </div>
        ) : null}
        {row.usMedian != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">U.S. median annual wage</div>
            <div className="jp-stat-value">{formatUsd(row.usMedian)}</div>
          </div>
        ) : null}
        {row.nycEmployment != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">NY metro employment</div>
            <div className="jp-stat-value">{row.nycEmployment.toLocaleString()}</div>
          </div>
        ) : null}
        {row.usEmployment != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">U.S. employment</div>
            <div className="jp-stat-value">{row.usEmployment.toLocaleString()}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function SchoolEducatorPayDetail({row}: {row: SchoolEducatorPayRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{formatNycJobTitle(row.title)}</h2>
      <p className="jp-muted">{formatNycAgencyLabel(row.employer)} · {row.region}</p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official payroll
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Avg total pay</div>
          <div className="jp-stat-value">{formatUsd(row.avgTotalPay)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Avg base salary</div>
          <div className="jp-stat-value">{formatUsd(row.avgBaseSalary)}</div>
        </div>
        {row.avgOvertime != null && row.avgOvertime > 0 ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Avg overtime</div>
            <div className="jp-stat-value">{formatUsd(row.avgOvertime)}</div>
          </div>
        ) : null}
        <div className="jp-stat">
          <div className="jp-stat-label">Employees in title</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Payroll year</div>
          <div className="jp-stat-value">{row.programYear}</div>
        </div>
      </div>
    </div>
  )
}

export function CollegeScorecardDetail({row}: {row: CollegeScorecardRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      <p className="jp-muted">
        {row.city}, {row.state}
        {row.enrollment ? ` · ${row.enrollment.toLocaleString()} undergraduates` : ''}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          College Scorecard data
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        {row.medianEarnings10yr != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Median earnings 10 years after entry</div>
            <div className="jp-stat-value">{formatUsd(row.medianEarnings10yr)}</div>
          </div>
        ) : null}
        {row.tuitionSticker != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">In-state / sticker tuition</div>
            <div className="jp-stat-value">{formatUsd(row.tuitionSticker)}</div>
          </div>
        ) : null}
        {row.netPrice != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Average net price</div>
            <div className="jp-stat-value">{formatUsd(row.netPrice)}</div>
          </div>
        ) : null}
        {row.medianDebt != null ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Median debt at completion</div>
            <div className="jp-stat-value">{formatUsd(row.medianDebt)}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function NycCampaignFinanceDetail({row}: {row: NycCampaignFinanceRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.candidateName}</h2>
      <p className="jp-muted">
        {row.office} · {row.electionCycle} election cycle
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          NYC Open Data
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Net contributions</div>
          <div className="jp-stat-value">{formatUsd(row.contributionsNet)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Public matching / funds received</div>
          <div className="jp-stat-value">{formatUsd(row.publicFundsReceived)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Matching funds (reported)</div>
          <div className="jp-stat-value">{formatUsd(row.matchingFunds)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Net spending</div>
          <div className="jp-stat-value">{formatUsd(row.spendingNet)}</div>
        </div>
      </div>
    </div>
  )
}

export function FecCandidateFinanceDetail({row}: {row: FecCandidateFinanceRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.name}</h2>
      <p className="jp-muted">
        {row.office}
        {row.state ? ` · ${row.state}` : ''} · {row.party} · cycle {row.cycleYear}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          FEC bulk data
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Total receipts</div>
          <div className="jp-stat-value">{formatUsd(row.receiptsTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Total disbursements</div>
          <div className="jp-stat-value">{formatUsd(row.disbursementsTotal)}</div>
        </div>
        <div className="jp-stat">
          <div className="jp-stat-label">Cash on hand (close)</div>
          <div className="jp-stat-value">{formatUsd(row.cashOnHandClose)}</div>
        </div>
        {row.coverageThrough ? (
          <div className="jp-stat">
            <div className="jp-stat-label">Coverage through</div>
            <div className="jp-stat-value">{row.coverageThrough}</div>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function FederalContractAwardDetail({row}: {row: FederalContractAwardRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.recipientName}</h2>
      <p className="jp-muted">
        {row.awardingAgency} · Award {row.awardId} · {row.performanceState} · {row.fiscalYear}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          USASpending award
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Obligated amount</div>
          <div className="jp-stat-value">{formatUsd(row.obligatedAmount)}</div>
        </div>
      </div>
    </div>
  )
}

export function FederalContractRecipientDetail({row}: {row: FederalContractRecipientRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.recipientName}</h2>
      <p className="jp-muted">
        Federal contractor obligated total · {row.performanceState} · {row.fiscalYear}
      </p>
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          USASpending recipient
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Obligated total</div>
          <div className="jp-stat-value">{formatUsd(row.obligatedAmount)}</div>
        </div>
      </div>
    </div>
  )
}

export function NycCityContractDetail({row}: {row: NycCityContractRow}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.vendor}</h2>
      <p className="jp-muted">
        {row.agency} · FY{row.fiscalYear} · {row.contractId}
      </p>
      {row.purpose ? <p className="jp-muted">{row.purpose}</p> : null}
      <SourceLine>
        {row.sourceLabel} (
        <a href={row.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          Checkbook NYC API
        </a>
        {row.detailUrl ? (
          <>
            {' '}
            ·{' '}
            <a href={row.detailUrl} className="jp-link" target="_blank" rel="noreferrer">
              contract lookup
            </a>
          </>
        ) : null}
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <div className="jp-stat">
          <div className="jp-stat-label">Current contract value</div>
          <div className="jp-stat-value">{formatUsd(row.contractValue)}</div>
        </div>
      </div>
    </div>
  )
}