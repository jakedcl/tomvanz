'use client'

import {useDismissibleOpen} from '@/components/john-pay/money-api-dropdown'
import {
  DATASET_TAB_OPTIONS,
  type DatasetFilter,
} from '@/lib/john-pay/unified-search-logic'
import {useCallback, useEffect, useId, useRef, useState} from 'react'

type Props = {
  dataset: DatasetFilter
  countsByTab?: Record<string, number>
  onSelect: (id: DatasetFilter) => void
}

export function DatasetTabStrip({dataset, countsByTab, onSelect}: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [desktopTabRow, setDesktopTabRow] = useState(false)
  const pinRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const tabButtonRefs = useRef<Partial<Record<DatasetFilter, HTMLButtonElement | null>>>({})
  const menuId = useId()
  useDismissibleOpen(menuOpen, setMenuOpen, pinRef)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const sync = () => {
      setDesktopTabRow(mq.matches)
      if (mq.matches) setMenuOpen(false)
    }
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const resetTabScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollLeft = 0
  }, [])

  const scrollTabIntoView = useCallback(
    (id: DatasetFilter) => {
      if (id === 'all') {
        resetTabScroll()
        return
      }
      const node = tabButtonRefs.current[id]
      node?.scrollIntoView({behavior: 'smooth', block: 'nearest', inline: 'start'})
    },
    [resetTabScroll],
  )

  const pickFromMenu = useCallback(
    (id: DatasetFilter) => {
      onSelect(id)
      setMenuOpen(false)
      requestAnimationFrame(() => {
        if (id === 'all') resetTabScroll()
        else scrollTabIntoView(id)
      })
    },
    [onSelect, resetTabScroll, scrollTabIntoView],
  )

  const scrollTabs = DATASET_TAB_OPTIONS.filter((tab) => tab.id !== 'all')

  const allTabClass =
    dataset === 'all' ? 'jp-dataset-tab jp-dataset-tab-active' : 'jp-dataset-tab'

  return (
    <div className="jp-dataset-tabs-row" role="tablist" aria-label="Pay record sources">
      <div className="jp-dataset-tabs-pin jp-dataset-tabs-pin--mobile" ref={pinRef}>
        <button
          type="button"
          role="tab"
          aria-selected={dataset === 'all' && !desktopTabRow}
          aria-hidden={desktopTabRow}
          tabIndex={desktopTabRow ? -1 : undefined}
          className={
            dataset === 'all' && !desktopTabRow
              ? 'jp-dataset-tab jp-dataset-tab-menu-trigger jp-dataset-tab-active'
              : 'jp-dataset-tab jp-dataset-tab-menu-trigger'
          }
          aria-label="All categories"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-controls={menuOpen ? menuId : undefined}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="jp-dataset-tab-menu-label">All</span>
          <span className="jp-dataset-tab-menu-chevron" aria-hidden />
        </button>
        {menuOpen ? (
          <div id={menuId} className="jp-menu-panel jp-menu-panel--tabs" role="menu" aria-label="Pay categories">
            {DATASET_TAB_OPTIONS.map((tab) => {
              const count = countsByTab?.[tab.id]
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="menuitem"
                  className={
                    dataset === tab.id ? 'jp-menu-item jp-menu-item-active' : 'jp-menu-item'
                  }
                  onClick={() => pickFromMenu(tab.id)}
                >
                  <span className="jp-menu-item-label">{tab.label}</span>
                  {typeof count === 'number' ? (
                    <span className="jp-menu-item-count">{count.toLocaleString('en-US')}</span>
                  ) : null}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      <div className="jp-dataset-tabs-scroll">
        <div ref={scrollRef} className="jp-dataset-tabs jp-scroll-hide">
        <button
          type="button"
          role="tab"
          aria-selected={dataset === 'all' && desktopTabRow}
          aria-hidden={!desktopTabRow}
          tabIndex={desktopTabRow ? undefined : -1}
          className={`jp-dataset-tab-all-desktop ${desktopTabRow ? allTabClass : 'jp-dataset-tab'}`}
          onClick={() => onSelect('all')}
        >
          All
        </button>
        {scrollTabs.map((tab) => (
          <button
            key={tab.id}
            ref={(node) => {
              tabButtonRefs.current[tab.id] = node
            }}
            type="button"
            role="tab"
            aria-selected={dataset === tab.id}
            className={dataset === tab.id ? 'jp-dataset-tab jp-dataset-tab-active' : 'jp-dataset-tab'}
            onClick={() => onSelect(tab.id)}
          >
            {tab.label}
          </button>
        ))}
        </div>
      </div>
    </div>
  )
}