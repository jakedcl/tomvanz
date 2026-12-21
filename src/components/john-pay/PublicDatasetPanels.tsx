'use client'

import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import {adjustNominalPay, formatColHint, rppForNyc} from '@/lib/john-pay/col-adjust'
import type {
  BeaRppSnapshot,
  FederalPayRow,
  NonprofitPayRow,
  NycPayrollRow,
  SecCompanyMetrics,
} from '@/lib/john-pay/types'

export function NycPayrollDetail({
  row,
  fiscalYear,
  sourceUrl,
  colAdjusted,
  bea,
}: {
  row: NycPayrollRow
  fiscalYear: number
  sourceUrl: string
  colAdjusted: boolean
  bea: BeaRppSnapshot | null
}) {
  const rpp = rppForNyc(bea)
  const showTotal = row.avgTotalPay ?? row.avgBaseSalary
  const adjTotal = colAdjusted ? adjustNominalPay(showTotal, rpp) : null
  const adjBase = colAdjusted ? adjustNominalPay(row.avgBaseSalary, rpp) : null
  const adjOt = colAdjusted && row.avgOvertime ? adjustNominalPay(row.avgOvertime, rpp) : null

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.title}</h2>
      <p className="jp-muted">{row.agency}</p>
      <SourceLine>
        NYC Open Data citywide payroll · fiscal year {fiscalYear} · active full-time employees (
        <a href={sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official dataset
        </a>
        )
      </SourceLine>
      <div className="jp-stat-grid">
        <ColStat label="Avg total pay" value={showTotal} adj={adjTotal} col={colAdjusted} rpp={rpp} />
        <div className="jp-stat">
          <div className="jp-stat-label">Headcount</div>
          <div className="jp-stat-value">{row.headcount.toLocaleString()}</div>
        </div>
        <ColStat label="Avg base salary" value={row.avgBaseSalary} adj={adjBase} col={colAdjusted} rpp={rpp} />
        {row.avgOvertime != null && row.avgOvertime > 0 ? (
          <ColStat label="Avg overtime" value={row.avgOvertime} adj={adjOt} col={colAdjusted} rpp={rpp} />
        ) : null}
      </div>
    </div>
  )
}

export function FederalPayDetail({row, sourceLabel}: {row: FederalPayRow; sourceLabel: string}) {
  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{row.occupation.replace(/^\d+-/, '')}</h2>
      <p className="jp-muted">{row.agency.replace(/^[^:]+:\s*/, '')}</p>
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

function ColStat({
  label,
  value,
  adj,
  col,
  rpp,
}: {
  label: string
  value: number
  adj: number | null
  col: boolean
  rpp: number | null
}) {
  const display = col && adj != null ? adj : value
  return (
    <div className="jp-stat">
      <div className="jp-stat-label">{label}</div>
      <div className="jp-stat-value">{formatUsd(display)}</div>
      {col && adj != null && rpp != null ? (
        <div className="jp-col-hint">{formatColHint(rpp)}</div>
      ) : null}
    </div>
  )
}