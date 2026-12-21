'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {formatUsd} from '@/components/john-pay/format'
import {PayRangeBar} from '@/components/john-pay/PayRangeBar'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {ladderHasData} from '@/components/john-pay/WageLadder'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {placementOnLadder} from '@/lib/john-pay/ladder-percentile'
import {adjustNominalPay, formatColHint, rppForMetro} from '@/lib/john-pay/col-adjust'
import type {BeaRppSnapshot, BlsWageLadder} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

type Props = {
  job: {title: string; soc: string} | null
  jobOptions: {key: string; title: string}[]
  onJobKey: (key: string) => void
  jobKey: string | null
  metroId: string
  onMetro: (id: string) => void
  compare: boolean
  onCompare: (v: boolean) => void
  metroB: string
  onMetroB: (id: string) => void
  ladderA: BlsWageLadder | null
  ladderB: BlsWageLadder | null
  metroLabel: (id: string) => string
  colAdjusted?: boolean
  bea?: BeaRppSnapshot | null
}

function parseSalaryInput(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return null
  const n = Number(digits)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function JobPanel({
  job,
  jobOptions,
  onJobKey,
  jobKey,
  metroId,
  onMetro,
  compare,
  onCompare,
  metroB,
  onMetroB,
  ladderA,
  ladderB,
  metroLabel,
  colAdjusted = false,
  bea = null,
}: Props) {
  const [salaryInput, setSalaryInput] = useState('')

  const checkSalary = useMemo(() => parseSalaryInput(salaryInput), [salaryInput])

  if (!job) {
    return <p className="jp-panel jp-muted">Search for a job or tap a starter pill above.</p>
  }

  const jobTitle = humanizeLabel(job.title)
  const areaA = metroLabel(metroId)
  const areaB = metroLabel(metroB)

  const displayMedian = (metro: string, median: number | null | undefined) => {
    if (median == null) return null
    if (!colAdjusted) return median
    const rpp = rppForMetro(bea, metro)
    return adjustNominalPay(median, rpp) ?? median
  }

  const medianA = displayMedian(metroId, ladderA?.median)
  const medianB = displayMedian(metroB, ladderB?.median)
  const rppA = colAdjusted ? rppForMetro(bea, metroId) : null

  const diff =
    medianA != null && medianB != null
      ? {
          usd: medianA - medianB,
          pct: Math.round(((medianA - medianB) / medianB) * 100),
        }
      : null

  const placementA = checkSalary && ladderA ? placementOnLadder(checkSalary, ladderA) : null
  const placementB = checkSalary && compare && ladderB ? placementOnLadder(checkSalary, ladderB) : null

  const placementLine = (placement: typeof placementA, area: string) => {
    if (!placement?.percentile) return null
    return `Higher than ~${placement.percentile}% of ${jobTitle} in ${area}`
  }

  return (
    <section className="jp-panel jp-job-panel">
      <h2 className="jp-panel-title jp-job-heading">{jobTitle}</h2>
      <SourceLine>Source: Bureau of Labor Statistics (BLS) · all U.S. workers in this metro</SourceLine>
      <div className="jp-job-pickers">
        <div className="jp-picker">
          <label className="jp-picker-label" htmlFor="jp-job-select">
            Job
          </label>
          <select
            id="jp-job-select"
            className="jp-select"
            value={jobKey ?? ''}
            onChange={(e) => onJobKey(e.target.value)}
          >
            {jobOptions.map((j) => (
              <option key={j.key} value={j.key}>
                {humanizeLabel(j.title)}
              </option>
            ))}
          </select>
        </div>
        <div className="jp-picker">
          <label className="jp-picker-label" htmlFor="jp-metro">
            Metro area
          </label>
          <select id="jp-metro" className="jp-select" value={metroId} onChange={(e) => onMetro(e.target.value)}>
            {JOHN_PAY_METROS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {ladderHasData(ladderA) && medianA != null ? (
        <div className="jp-hero">
          <p className="jp-hero-label">
            Typical pay in {areaA}
            {colAdjusted && rppA != null ? ` · ${formatColHint(rppA)}` : ''}
          </p>
          <p className="jp-hero-value jp-tabular">{formatUsd(medianA)}</p>
          {ladderA ? <PayRangeBar ladder={ladderA} salaryMarker={checkSalary} /> : null}
        </div>
      ) : (
        <NoDataNote area={areaA} />
      )}

      <label className="jp-picker-label" htmlFor="jp-salary-check">
        See where a salary ranks
      </label>
      <input
        id="jp-salary-check"
        className="jp-input"
        inputMode="numeric"
        placeholder="Enter yearly pay, e.g. 150000"
        value={salaryInput}
        onChange={(e) => setSalaryInput(e.target.value)}
      />
      {placementLine(placementA, areaA) ? (
        <p className="jp-placement">{placementLine(placementA, areaA)}</p>
      ) : null}

      <button
        type="button"
        className="jp-btn-quiet"
        onClick={() => onCompare(!compare)}
        aria-expanded={compare}
      >
        {compare ? 'Hide city comparison' : 'Compare with another city'}
      </button>

      {compare ? (
        <div className="jp-job-compare-block">
          <div className="jp-picker">
            <label className="jp-picker-label" htmlFor="jp-metro-b">
              Compare metro area
            </label>
            <select id="jp-metro-b" className="jp-select" value={metroB} onChange={(e) => onMetroB(e.target.value)}>
              {JOHN_PAY_METROS.filter((m) => m.id !== metroId).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          {ladderHasData(ladderB) && medianB != null ? (
            <CompactHero area={areaB} median={medianB} colHint={colAdjusted ? rppForMetro(bea, metroB) : null} />
          ) : (
            <NoDataNote area={areaB} />
          )}
          {placementLine(placementB, areaB) ? (
            <p className="jp-placement">{placementLine(placementB, areaB)}</p>
          ) : null}
          {diff ? (
            <p className="jp-compare-summary">
              {areaA} pays {formatUsd(Math.abs(diff.usd))} ({diff.pct >= 0 ? '+' : ''}
              {diff.pct}%) {diff.usd >= 0 ? 'more' : 'less'} than {areaB} for this job.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function CompactHero({
  area,
  median,
  colHint,
}: {
  area: string
  median: number
  colHint: number | null
}) {
  return (
    <div className="jp-hero jp-hero-compact">
      <p className="jp-hero-label">
        Typical pay in {area}
        {colHint != null ? ` · ${formatColHint(colHint)}` : ''}
      </p>
      <p className="jp-hero-value jp-tabular">{formatUsd(median)}</p>
    </div>
  )
}

function NoDataNote({area}: {area: string}) {
  return (
    <p className="jp-muted jp-no-bls">
      We don&apos;t have enough public wage data for this job in {area}. Try U.S. national or a bigger city.
    </p>
  )
}