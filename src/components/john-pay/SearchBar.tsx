'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {useEffect, useId, useMemo, useRef, useState} from 'react'

export type SearchSuggestion =
  | {kind: 'company'; id: string; label: string; sub?: string}
  | {kind: 'job'; key: string; label: string; sub?: string}
  | {kind: 'unified'; recordId: string; label: string; sub?: string; sourceBadge: string}

type Props = {
  query: string
  onQueryChange: (q: string) => void
  suggestions: SearchSuggestion[]
  onPick: (s: SearchSuggestion) => void
}

export function SearchBar({query, onQueryChange, suggestions, onPick}: Props) {
  const inputId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  const showList = open && query.trim().length > 0

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const list = useMemo(() => {
    const seen = new Set<string>()
    const out: SearchSuggestion[] = []
    for (const s of suggestions) {
      const dedupeKey =
        s.kind === 'company'
          ? `c:${s.id}`
          : s.kind === 'unified'
            ? `u:${s.recordId}`
            : `j:${s.key}`
      if (seen.has(dedupeKey)) continue
      seen.add(dedupeKey)
      out.push(s)
    }
    return out
  }, [suggestions])

  return (
    <div className="jp-search-wrap" ref={wrapRef}>
      <label className="jp-sr-only" htmlFor={inputId}>
        Search a company or job
      </label>
      <input
        id={inputId}
        className="jp-search"
        placeholder="Search a company (e.g. Apple) or job (e.g. Pilot)..."
        value={query}
        onChange={(e) => {
          onQueryChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false)
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        autoComplete="off"
      />
      {showList ? (
        <ul className="jp-suggestions" role="listbox">
          {list.length === 0 ? (
            <li className="jp-suggestion-empty">No matching companies or jobs</li>
          ) : (
            list.map((s) => (
              <li
                key={
                  s.kind === 'company'
                    ? `c:${s.id}`
                    : s.kind === 'unified'
                      ? `u:${s.recordId}`
                      : `j:${s.key}`
                }
              >
                <button
                  type="button"
                  className="jp-suggestion"
                  onClick={() => {
                    onPick(s)
                    setOpen(false)
                  }}
                >
                  <span className="jp-suggestion-kind">
                    {s.kind === 'company'
                      ? 'Company'
                      : s.kind === 'unified'
                        ? s.sourceBadge
                        : 'Job'}
                  </span>
                  <span>{s.kind === 'unified' ? s.label : humanizeLabel(s.label)}</span>
                  {s.sub ? <span className="jp-muted">{s.sub}</span> : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  )
}