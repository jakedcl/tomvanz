'use client'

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
  FederalPayRow,
  NonprofitPayRow,
  NycPayrollRow,
  NyStateSalaryScheduleRow,
  PrevailingWageRow,
  RegionalPayrollRow,
  SecCompanyMetrics,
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
        <a href={sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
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