'use client'

import type {PayStarterChip} from '@/lib/john-pay/starter-chips'
import {useId} from 'react'

type Props = {
  query: string
  onQueryChange: (q: string) => void
  starterChips?: PayStarterChip[]
  onStarterChip?: (query: string) => void
}

export function SearchBar({query, onQueryChange, starterChips = [], onStarterChip}: Props) {
  const inputId = useId()

  const hasQuery = query.trim().length > 0
  const showInlineChips = !hasQuery && starterChips.length > 0

  return (
    <div className="jp-search-wrap">
      <label className="jp-sr-only" htmlFor={inputId}>
        Search a company or job
      </label>
      <div className="jp-search-shell">
        <input
          id={inputId}
          className={`jp-search${showInlineChips ? ' jp-search-has-inline-chips' : ''}${hasQuery ? ' jp-search-has-clear' : ''}`}
          placeholder="Search a company (e.g. Apple) or job (e.g. Pilot)..."
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              onQueryChange('')
              ;(e.target as HTMLInputElement).blur()
            }
          }}
          autoComplete="off"
        />
        {showInlineChips ? (
          <div className="jp-search-inline-chips jp-scroll-hide" role="list" aria-label="Quick picks">
            {starterChips.map((chip, i) => (
              <button
                key={chip.query}
                type="button"
                role="listitem"
                className={`jp-inline-chip${i >= 3 ? ' jp-inline-chip-narrow-hide' : ''}${i >= 2 ? ' jp-inline-chip-mobile-hide' : ''}`}
                onClick={() => onStarterChip?.(chip.query)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        ) : null}
        {hasQuery ? (
          <button
            type="button"
            className="jp-search-clear"
            aria-label="Clear search"
            onClick={() => onQueryChange('')}
          >
            ×
          </button>
        ) : null}
      </div>
    </div>
  )
}