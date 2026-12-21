'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {formatUsd} from '@/components/john-pay/format'
import {SourceLine} from '@/components/john-pay/SourceLine'
import type {JohnPayIndex} from '@/lib/john-pay/types'
import {useMemo, useState} from 'react'

const MIN_FILINGS = 15

export type TopSort = 'median' | 'filings'

type Props = {
  employers: JohnPayIndex['employers']
  employerListSize: number
  popularJobs: {key: string; title: string}[]
  onOpenCompany: (id: string) => void
  onPickJob: (key: string, label: string) => void
}

export function ExploreHomePanel({
  employers,
  employerListSize,
  popularJobs,
  onOpenCompany,
  onPickJob,
}: Props) {
  const [sort, setSort] = useState<TopSort>('median')

  const rows = useMemo(() => {
    const list = employers.filter((e) => e.filings >= MIN_FILINGS)
    const sorted =
      sort === 'median'
        ? [...list].sort((a, b) => b.median - a.median)
        : [...list].sort((a, b) => b.filings - a.filings)
    return sorted.slice(0, 50)
  }, [employers, sort])

  return (
    <section className="jp-panel jp-explore-home">
      <div className="jp-sort-toggle" role="group" aria-label="Sort companies">
        <button
          type="button"
          className={sort === 'median' ? 'jp-sort-btn jp-sort-active' : 'jp-sort-btn'}
          onClick={() => setSort('median')}
        >
          Highest median pay
        </button>
        <button
          type="button"
          className={sort === 'filings' ? 'jp-sort-btn jp-sort-active' : 'jp-sort-btn'}
          onClick={() => setSort('filings')}
        >
          Most filings
        </button>
      </div>

      {popularJobs.length > 0 ? (
        <div className="jp-popular-jobs">
          <p className="jp-popular-label">Popular jobs (BLS)</p>
          <div className="jp-chips-scroll jp-scroll-hide" role="list">
            {popularJobs.map((j) => (
              <button
                key={j.key}
                type="button"
                role="listitem"
                className="jp-chip jp-chip-job"
                onClick={() => onPickJob(j.key, j.title)}
              >
                {humanizeLabel(j.title)}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <h2 className="jp-home-heading">Companies by H-1B median base pay</h2>
      <SourceLine>
        U.S. DOL H-1B filings · top {employerListSize.toLocaleString('en-US')} employers by filing volume · base pay
        only
      </SourceLine>
      <ol className="jp-top-list">
        {rows.map((e, i) => (
          <li key={e.id}>
            <button type="button" className="jp-top-row" onClick={() => onOpenCompany(e.id)}>
              <span className="jp-top-rank">{i + 1}</span>
              <span className="jp-top-name">{humanizeLabel(e.name)}</span>
              <span className="jp-top-pay jp-tabular">{formatUsd(e.median)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  )
}