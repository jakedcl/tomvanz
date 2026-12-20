'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import type {EmployerRecord, JohnPayIndex} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

const MIN_FILINGS = 15

type Props = {
  employers: JohnPayIndex['employers']
  onOpenCompany: (id: string) => void
}

export function LeaderboardPanel({employers, onOpenCompany}: Props) {
  const [roleFilter, setRoleFilter] = useState('')
  const [cityFilter, setCityFilter] = useState('')

  const cities = useMemo(() => {
    const counts = new Map<string, number>()
    for (const e of employers) {
      for (const c of e.topCities) {
        counts.set(c, (counts.get(c) ?? 0) + 1)
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([c]) => c)
  }, [employers])

  const rows = useMemo(() => {
    const rf = roleFilter.trim().toLowerCase()
    const cf = cityFilter.trim().toLowerCase()
    let list = employers.filter((e) => e.filings >= MIN_FILINGS)
    if (rf) {
      list = list.filter((e) => e.roles.some((r) => r.title.toLowerCase().includes(rf)))
    }
    if (cf) {
      list = list.filter((e) =>
        e.topCities.some((c) => humanizeLabel(c).toLowerCase().includes(cf) || c.toLowerCase().includes(cf)),
      )
    }
    return [...list].sort((a, b) => b.median - a.median)
  }, [cityFilter, employers, roleFilter])

  const topMedian = rows[0]?.median ?? 1

  return (
    <section className="jp-panel">
      <h2 className="jp-panel-title">Top payers</h2>
      <p className="jp-muted">Ranked by median disclosed H-1B base salary (min. {MIN_FILINGS} certified filings).</p>

      <div className="jp-filter-grid">
        <div>
          <label className="jp-field-label" htmlFor="jp-lb-role">
            Role filter
          </label>
          <input
            id="jp-lb-role"
            className="jp-input"
            placeholder="e.g. software engineer"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          />
        </div>
        <div>
          <label className="jp-field-label" htmlFor="jp-lb-city">
            City / state
          </label>
          <input
            id="jp-lb-city"
            className="jp-input"
            list="jp-city-list"
            placeholder="e.g. Seattle"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
          />
          <datalist id="jp-city-list">
            {cities.map((c) => (
              <option key={c} value={humanizeLabel(c)} />
            ))}
          </datalist>
        </div>
      </div>

      <ol className="jp-leaderboard">
        {rows.slice(0, 100).map((e, i) => (
          <LeaderboardRow
            key={e.id}
            rank={i + 1}
            employer={e}
            scale={topMedian}
            onOpen={() => onOpenCompany(e.id)}
          />
        ))}
      </ol>
      {rows.length === 0 ? <p className="jp-muted">No companies match these filters.</p> : null}
    </section>
  )
}

function LeaderboardRow({
  rank,
  employer,
  scale,
  onOpen,
}: {
  rank: number
  employer: EmployerRecord
  scale: number
  onOpen: () => void
}) {
  const bar = Math.max(6, Math.round((employer.median / scale) * 100))
  return (
    <li>
      <button type="button" className="jp-leaderboard-row" onClick={onOpen}>
        <span className="jp-lb-rank">{rank}</span>
        <span className="jp-lb-main">
          <span className="jp-lb-name">{humanizeLabel(employer.name)}</span>
          <span className="jp-bar-track jp-lb-bar">
            <span className="jp-bar-fill jp-bar-fill-accent" style={{width: `${bar}%`}} />
          </span>
          <span className="jp-muted jp-lb-meta">
            {formatUsdShort(employer.p25)} – {formatUsdShort(employer.p75)} typical · {employer.filings} filings
          </span>
        </span>
        <span className="jp-lb-median">{formatUsd(employer.median)}</span>
      </button>
    </li>
  )
}