'use client'

import {formatUsdCompact} from '@/components/john-pay/format'
import {
  compareHeadline,
  compareMultiple,
  payAmountForCompare,
} from '@/lib/john-pay/compare-utils'
import {sourceBadgeLabel} from '@/lib/john-pay/source-badge'
import type {MoneyApiCompareStarter, UnifiedSearchRecord} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

type Props = {
  starters: MoneyApiCompareStarter[]
  recordsById: Map<string, UnifiedSearchRecord>
  recordsLoading: boolean
  initialSlotIds?: string[] | null
  onRequestAllRecords: () => void
  onOpenRecord: (record: UnifiedSearchRecord) => void
}

const SLOT_COUNT = 3

function slotsFromSeed(
  seed: string[] | null | undefined,
  recordsById: Map<string, UnifiedSearchRecord>,
): (string | null)[] {
  const next: (string | null)[] = [null, null, null]
  seed?.slice(0, SLOT_COUNT).forEach((id, i) => {
    next[i] = recordsById.has(id) ? id : null
  })
  return next
}

export function MoneyApiComparePanel({
  starters,
  recordsById,
  recordsLoading,
  initialSlotIds,
  onRequestAllRecords,
  onOpenRecord,
}: Props) {
  const [slotIds, setSlotIds] = useState<(string | null)[]>(() =>
    slotsFromSeed(initialSlotIds, recordsById),
  )
  const [query, setQuery] = useState('')

  const selected = useMemo(
    () =>
      slotIds
        .map((id) => (id ? recordsById.get(id) ?? null : null))
        .filter((r): r is UnifiedSearchRecord => r != null),
    [slotIds, recordsById],
  )

  const multiple = compareMultiple(selected)

  const searchHits = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || recordsById.size === 0) return []
    const out: UnifiedSearchRecord[] = []
    for (const r of recordsById.values()) {
      const hay = r.searchText ?? `${r.title} ${r.subtitle ?? ''}`.toLowerCase()
      if (!hay.includes(q)) continue
      out.push(r)
      if (out.length >= 12) break
    }
    return out
  }, [query, recordsById])

  const applyStarter = (starter: MoneyApiCompareStarter) => {
    const next: (string | null)[] = [null, null, null]
    starter.recordIds.slice(0, SLOT_COUNT).forEach((id, i) => {
      next[i] = recordsById.has(id) ? id : null
    })
    setSlotIds(next)
    setQuery('')
  }

  const addToSlot = (id: string) => {
    setSlotIds((prev) => {
      if (prev.includes(id)) return prev
      const next = [...prev]
      const empty = next.findIndex((s) => !s)
      if (empty >= 0) next[empty] = id
      else next[SLOT_COUNT - 1] = id
      return next
    })
    setQuery('')
  }

  const clearSlots = () => setSlotIds([null, null, null])

  return (
    <div className="jp-compare-panel">
      <p className="jp-muted jp-compare-intro">
        Pick two or three records from across Money API to see headline figures, exact multiples, and source links side
        by side.
      </p>

      {starters.length > 0 ? (
        <div className="jp-compare-starters" role="group" aria-label="Starter comparisons">
          {starters.map((s) => (
            <button
              key={s.id}
              type="button"
              className="jp-inline-chip jp-compare-starter-btn"
              onClick={() => applyStarter(s)}
            >
              {s.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="jp-compare-search">
        <input
          type="search"
          className="jp-input"
          placeholder="Search to add a record…"
          value={query}
          onChange={(e) => {
            if (recordsById.size === 0) onRequestAllRecords()
            setQuery(e.target.value)
          }}
          aria-label="Search records to compare"
        />
        {recordsLoading && query ? (
          <p className="jp-muted" aria-live="polite">
            Loading full index…
          </p>
        ) : null}
        {searchHits.length > 0 ? (
          <ul className="jp-compare-search-hits">
            {searchHits.map((r) => (
              <li key={r.id}>
                <button type="button" className="jp-compare-hit" onClick={() => addToSlot(r.id)}>
                  <span className="jp-compare-hit-title">{r.title}</span>
                  <span className="jp-source-pill">{sourceBadgeLabel(r)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {multiple ? <p className="jp-compare-multiple-pill">{multiple}</p> : null}

      <div className={`jp-compare-grid jp-compare-grid-${Math.max(selected.length, 2)}`}>
        {slotIds.map((id, idx) => {
          const record = id ? recordsById.get(id) : null
          const headline = record ? compareHeadline(record) : null
          const pay = record ? payAmountForCompare(record) : null
          return (
            <CompareSlot
              key={idx}
              index={idx}
              record={record}
              headline={headline}
              pay={pay}
              onClear={() => setSlotIds((prev) => prev.map((s, i) => (i === idx ? null : s)))}
              onOpen={record ? () => onOpenRecord(record) : undefined}
            />
          )
        })}
      </div>

      {selected.length > 0 ? (
        <button type="button" className="jp-btn-secondary jp-compare-clear" onClick={clearSlots}>
          Clear comparison
        </button>
      ) : null}
    </div>
  )
}

function CompareSlot({
  index,
  record,
  headline,
  pay,
  onClear,
  onOpen,
}: {
  index: number
  record: UnifiedSearchRecord | null | undefined
  headline: {value: string; caption: string} | null
  pay: number | null
  onClear: () => void
  onOpen?: () => void
}) {
  return (
    <div className="jp-compare-col">
      <div className="jp-compare-col-header">
        <span className="jp-muted">Item {index + 1}</span>
        {record ? (
          <button type="button" className="jp-compare-slot-clear" onClick={onClear} aria-label="Remove from comparison">
            Remove
          </button>
        ) : null}
      </div>
      {!record ? (
        <p className="jp-muted jp-compare-empty-slot">Search above or tap a starter.</p>
      ) : (
        <>
          <p className="jp-compare-col-title">{record.title}</p>
          {record.subtitle ? <p className="jp-muted">{record.subtitle}</p> : null}
          <p className="jp-compare-col-headline">
            {headline?.value ?? '—'}
            {headline?.caption ? (
              <span className="jp-compare-col-caption"> {headline.caption}</span>
            ) : null}
          </p>
          {pay != null ? (
            <p className="jp-muted jp-compare-col-exact">{formatUsdCompact(pay)} exact</p>
          ) : null}
          <span className="jp-source-pill">{sourceBadgeLabel(record)}</span>
          {onOpen ? (
            <button type="button" className="jp-btn-secondary jp-compare-open-detail" onClick={onOpen}>
              Open detail
            </button>
          ) : null}
        </>
      )}
    </div>
  )
}