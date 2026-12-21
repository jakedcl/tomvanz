'use client'

import {useEffect, useMemo, useState} from 'react'
import {formatUsd, formatUsdHourly} from '@/components/john-pay/format'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {JOHN_PAY_DATA_BASE} from '@/lib/john-pay/john-pay-bundle'
import type {PaySchedule, PayScheduleTrack} from '@/lib/john-pay/types'

type Props = {
  schedule: PaySchedule
}

function pickTracks(schedule: PaySchedule, variantId: string | null, trackId: string | null) {
  const variants = schedule.variants?.length ? schedule.variants : null
  const activeVariant = variants?.find((v) => v.id === variantId) ?? variants?.[0] ?? null
  const tracks = activeVariant?.tracks ?? schedule.tracks
  const track = tracks.find((t) => t.id === trackId) ?? tracks[0]
  return {tracks, track, variantLabel: activeVariant?.label ?? null}
}

function StepTable({track}: {track: PayScheduleTrack}) {
  const isYos = (track.yosLabels?.length ?? 0) > 4
  const maxAnnual = Math.max(
    ...track.steps.map((s) => {
      if (s.annual != null) return s.annual
      if (s.monthly != null) return s.monthly * 12
      if (s.hourly != null) return s.hourly * 2080
      return 0
    }),
    1,
  )

  return (
    <div className="jp-step-table-wrap">
      <table className="jp-step-table">
        <thead>
          <tr>
            <th scope="col">{isYos ? 'Yrs of service' : 'Step'}</th>
            {!isYos && track.steps.some((s) => s.hourly != null) ? (
              <th scope="col">Hourly</th>
            ) : null}
            {track.steps.some((s) => s.monthly != null) ? <th scope="col">Monthly</th> : null}
            <th scope="col">Annual</th>
          </tr>
        </thead>
        <tbody>
          {track.steps.map((step) => {
            const annual =
              step.annual ??
              (step.monthly != null ? Math.round(step.monthly * 12) : null) ??
              (step.hourly != null ? Math.round(step.hourly * 2080) : null)
            const barPct =
              annual != null ? Math.max(6, Math.round((annual / maxAnnual) * 100)) : 0
            const rowClass = [
              step.highlight === 'start' ? 'jp-step-row-start' : '',
              step.highlight === 'top' ? 'jp-step-row-top' : '',
            ]
              .filter(Boolean)
              .join(' ')
            return (
              <tr key={step.label} className={rowClass || undefined}>
                <td>{step.label}</td>
                {!isYos && track.steps.some((s) => s.hourly != null) ? (
                  <td>{step.hourly != null ? formatUsdHourly(step.hourly) : '—'}</td>
                ) : null}
                {track.steps.some((s) => s.monthly != null) ? (
                  <td>{step.monthly != null ? formatUsd(step.monthly) : '—'}</td>
                ) : null}
                <td>
                  <span className="jp-step-annual-cell">
                    {annual != null ? (
                      <>
                        <span
                          className="jp-step-bar"
                          style={{width: `${barPct}%`}}
                          aria-hidden
                        />
                        <span className="jp-step-annual-value">{formatUsd(annual)}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function scheduleHasLadder(schedule: PaySchedule) {
  if (schedule.tracks?.length) return true
  return Boolean(schedule.variants?.some((v) => v.tracks?.length))
}

export function LazyPayScheduleDetail({stub}: {stub: PaySchedule}) {
  const needsFetch = !scheduleHasLadder(stub)
  const [schedule, setSchedule] = useState<PaySchedule | null>(
    needsFetch ? null : stub,
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!needsFetch) return
    const rel = stub.detailChunk ?? `schedules/${stub.id}.json`
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(`${JOHN_PAY_DATA_BASE}/${rel}`, {credentials: 'same-origin'})
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = (await res.json()) as PaySchedule
        if (!cancelled) setSchedule(data)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [needsFetch, stub])

  if (error) return <p className="jp-muted">Could not load schedule detail ({error}).</p>
  if (!schedule) return <p className="jp-muted">Loading pay schedule…</p>
  return <PayScheduleDetail schedule={schedule} />
}

export function PayScheduleDetail({schedule}: Props) {
  const variants = schedule.variants ?? []
  const [variantId, setVariantId] = useState<string | null>(variants[0]?.id ?? null)
  const {tracks, track, variantLabel} = useMemo(
    () => pickTracks(schedule, variantId, null),
    [schedule, variantId],
  )
  const [trackId, setTrackId] = useState(tracks[0]?.id ?? '')
  const active = useMemo(
    () => pickTracks(schedule, variantId, trackId).track,
    [schedule, variantId, trackId],
  )

  const showTrackPicker = tracks.length > 1

  return (
    <div className="jp-panel">
      <h2 className="jp-panel-title">{schedule.title}</h2>
      <p className="jp-muted">{schedule.subtitle}</p>
      <p className="jp-muted jp-schedule-summary">{schedule.summaryLine}</p>
      <SourceLine>
        {schedule.sourceLabel} (
        <a href={schedule.sourceUrl} className="jp-link" target="_blank" rel="noreferrer">
          official source
        </a>
        )
      </SourceLine>
      {schedule.notes ? <p className="jp-muted jp-panel-note">{schedule.notes}</p> : null}

      {variants.length > 1 ? (
        <label className="jp-schedule-picker">
          <span className="jp-schedule-picker-label">Track</span>
          <select
            className="jp-schedule-select"
            value={variantId ?? ''}
            onChange={(e) => {
              const nextVariantId = e.target.value
              setVariantId(nextVariantId)
              const nextTracks =
                variants.find((v) => v.id === nextVariantId)?.tracks ?? schedule.tracks
              setTrackId(
                trackId && nextTracks.some((t) => t.id === trackId)
                  ? trackId
                  : (nextTracks[0]?.id ?? ''),
              )
            }}
          >
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {variantLabel && variants.length <= 1 ? (
        <p className="jp-muted jp-schedule-variant-hint">{variantLabel}</p>
      ) : null}

      {showTrackPicker ? (
        <label className="jp-schedule-picker">
          <span className="jp-schedule-picker-label">
            {schedule.listKind === 'federal-gs-schedule'
              ? 'Grade'
              : schedule.listKind === 'school-educator'
                ? 'Degree / differential lane'
                : 'Grade / role'}
          </span>
          <select
            className="jp-schedule-select"
            value={trackId}
            onChange={(e) => setTrackId(e.target.value)}
          >
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {active ? <StepTable track={active} /> : null}

      {schedule.promotions?.length ? (
        <div className="jp-promo-block">
          <h3 className="jp-promo-title">Promotion maximums</h3>
          <ul className="jp-promo-list">
            {schedule.promotions.map((p) => (
              <li key={p.label}>
                <span>{p.label}</span>
                <span>{formatUsd(p.annual)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}