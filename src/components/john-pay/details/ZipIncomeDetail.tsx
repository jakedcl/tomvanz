'use client'

import {loadIrsZipFull} from '@/lib/john-pay/irs-zip-full-cache'
import {useEffect, useState} from 'react'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {formatUsd} from '@/components/john-pay/format'
import type {IrsZipIncomeRow} from '@/lib/john-pay/types'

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
