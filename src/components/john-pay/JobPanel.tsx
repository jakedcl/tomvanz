'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {formatUsd} from '@/components/john-pay/format'
import {employmentLineForLadder, WageStatRow} from '@/components/john-pay/WageStatRow'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import type {BlsWageLadder} from '@/lib/john-pay/types'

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
}

function ladderHasData(ladder: BlsWageLadder | null | undefined): boolean {
  return Boolean(ladder?.median != null && ladder.median > 0)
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
}: Props) {
  if (!job) {
    return <p className="jp-panel jp-muted">Search for a job or tap a starter pill above.</p>
  }

  const jobTitle = humanizeLabel(job.title)
  const areaA = metroLabel(metroId)
  const areaB = metroLabel(metroB)

  const medianA = ladderA?.median ?? null
  const medianB = ladderB?.median ?? null

  const diff =
    medianA != null && medianB != null
      ? {
          usd: medianA - medianB,
          pct: Math.round(((medianA - medianB) / medianB) * 100),
        }
      : null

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
            {jobKey && !jobOptions.some((j) => j.key === jobKey) ? (
              <option value={jobKey}>{humanizeLabel(job.title)}</option>
            ) : null}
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

      {ladderHasData(ladderA) && ladderA ? (
        <div className="jp-hero jp-hero-wage-stats">
          <p className="jp-hero-label">Pay in {areaA}</p>
          <WageStatRow
            ladder={ladderA}
            employmentLine={employmentLineForLadder(ladderA, areaA)}
          />
        </div>
      ) : (
        <NoDataNote area={areaA} />
      )}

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
          {ladderHasData(ladderB) && ladderB ? (
            <div className="jp-hero jp-hero-compact jp-hero-wage-stats">
              <p className="jp-hero-label">Pay in {areaB}</p>
              <WageStatRow
                ladder={ladderB}
                employmentLine={employmentLineForLadder(ladderB, areaB)}
              />
            </div>
          ) : (
            <NoDataNote area={areaB} />
          )}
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

function NoDataNote({area}: {area: string}) {
  return (
    <p className="jp-muted jp-no-bls">
      We don&apos;t have enough public wage data for this job in {area}. Try U.S. national or a bigger city.
    </p>
  )
}