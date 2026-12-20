'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {formatUsd} from '@/components/john-pay/format'
import {ladderHasData, WageLadder} from '@/components/john-pay/WageLadder'
import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {placementOnLadder} from '@/lib/john-pay/ladder-percentile'
import {medianFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import type {BlsWageLadder} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

type Props = {
  job: {title: string; soc: string} | null
  metroId: string
  onMetro: (id: string) => void
  compare: boolean
  onCompare: (v: boolean) => void
  metroB: string
  onMetroB: (id: string) => void
  ladderA: BlsWageLadder | null
  ladderB: BlsWageLadder | null
  metroLabel: (id: string) => string
  liveSource: string | null
}

function parseSalaryInput(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return null
  const n = Number(digits)
  return Number.isFinite(n) && n > 0 ? n : null
}

export function JobPanel({
  job,
  metroId,
  onMetro,
  compare,
  onCompare,
  metroB,
  onMetroB,
  ladderA,
  ladderB,
  metroLabel,
  liveSource,
}: Props) {
  const [salaryInput, setSalaryInput] = useState('')

  const checkSalary = useMemo(() => parseSalaryInput(salaryInput), [salaryInput])

  if (!job) {
    return <p className="jp-panel jp-muted">Pick a job from search or a chip above.</p>
  }

  const diff =
    ladderA?.median != null && ladderB?.median != null
      ? {
          usd: ladderA.median - ladderB.median,
          pct: Math.round(((ladderA.median - ladderB.median) / ladderB.median) * 100),
        }
      : null

  const placementA = checkSalary && ladderA ? placementOnLadder(checkSalary, ladderA) : null
  const placementB = checkSalary && compare && ladderB ? placementOnLadder(checkSalary, ladderB) : null

  const natMedian = medianFromSnapshot(job.soc, 'national')

  return (
    <section className="jp-panel">
      <h2 className="jp-panel-title">{humanizeLabel(job.title)}</h2>
      <p className="jp-muted">BLS market wages for this occupation by metro area or U.S. national.</p>

      <label className="jp-field-label" htmlFor="jp-salary-check">
        Check a salary
      </label>
      <input
        id="jp-salary-check"
        className="jp-input"
        inputMode="numeric"
        placeholder="e.g. 120000"
        value={salaryInput}
        onChange={(e) => setSalaryInput(e.target.value)}
      />

      <div className="jp-metro-row">
        <label className="jp-field-label" htmlFor="jp-metro">
          Area
        </label>
        <select id="jp-metro" className="jp-select" value={metroId} onChange={(e) => onMetro(e.target.value)}>
          {JOHN_PAY_METROS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <button type="button" className="jp-btn-secondary" onClick={() => onCompare(!compare)}>
          {compare ? 'Single city' : 'Compare two cities'}
        </button>
      </div>

      {compare ? (
        <div className="jp-metro-row">
          <label className="jp-field-label" htmlFor="jp-metro-b">
            Compare with
          </label>
          <select id="jp-metro-b" className="jp-select" value={metroB} onChange={(e) => onMetroB(e.target.value)}>
            {JOHN_PAY_METROS.filter((m) => m.id !== metroId).map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {liveSource ? (
        <p className="jp-muted jp-source-hint">Wage ladder source: {liveSource.replace('bls-', 'BLS ')}</p>
      ) : null}

      {placementA?.label && checkSalary ? (
        <p className="jp-placement jp-placement-a">{metroLabel(metroId)}: {placementA.label}</p>
      ) : null}
      {placementB?.label && checkSalary && compare ? (
        <p className="jp-placement jp-placement-b">
          {metroLabel(metroB)}: {placementB.label}
        </p>
      ) : null}

      <div className={compare ? 'jp-ladder-compare' : ''}>
        {ladderHasData(ladderA) ? (
          <WageLadder ladder={ladderA!} label={metroLabel(metroId)} salaryMarker={checkSalary} />
        ) : (
          <NoBlsNote area={metroLabel(metroId)} />
        )}
        {compare ? (
          ladderHasData(ladderB) ? (
            <WageLadder ladder={ladderB!} label={metroLabel(metroB)} salaryMarker={checkSalary} />
          ) : (
            <NoBlsNote area={metroLabel(metroB)} />
          )
        ) : null}
      </div>

      {compare && diff ? (
        <p className="jp-compare-summary">
          Median in {metroLabel(metroId)} is {formatUsd(diff.usd)} ({diff.pct >= 0 ? '+' : ''}
          {diff.pct}%) vs {metroLabel(metroB)}.
        </p>
      ) : null}

      <p className="jp-muted jp-national-hint">
        U.S. national BLS median: {natMedian != null ? formatUsd(natMedian) : 'Not published for this occupation at national level in our BLS snapshot.'}
      </p>
    </section>
  )
}

function NoBlsNote({area}: {area: string}) {
  return (
    <p className="jp-muted jp-no-bls">
      BLS does not publish OEWS wage percentiles for this job in {area} (or data is unavailable). Try U.S. national
      or a larger metro.
    </p>
  )
}