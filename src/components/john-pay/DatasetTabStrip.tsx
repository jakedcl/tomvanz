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

  const scrollTabIntoView = useCallback((id: DatasetFilter) => {
    if (id === 'all') return
    const node = tabButtonRefs.current[id]
    node?.scrollIntoView({behavior: 'smooth', block: 'nearest', inline: 'nearest'})
  }, [])

  const pickFromMenu = useCallback(
    (id: DatasetFilter) => {
      onSelect(id)
      setMenuOpen(false)
      requestAnimationFrame(() => scrollTabIntoView(id))
    },
    [onSelect, scrollTabIntoView],
  )

  const scrollTabs = DATASET_TAB_OPTIONS.filter((tab) => tab.id !== 'all')

  const allTabClass =
    dataset === 'all' ? 'jp-dataset-tab jp-dataset-tab-active' : 'jp-dataset-tab'

  return (
    <div className="jp-dataset-tabs-row" role="tablist" aria-label="Pay record sources">
      <div className="jp-dataset-tabs-pin jp-dataset-tabs-pin--mobile" ref={pinRef}>
        <div
          className={
            dataset === 'all' && !desktopTabRow
              ? 'jp-dataset-all-split jp-dataset-all-split-active'
              : 'jp-dataset-all-split'
          }
        >
          <button
            type="button"
            role="tab"
            aria-selected={dataset === 'all' && !desktopTabRow}
            aria-hidden={desktopTabRow}
            tabIndex={desktopTabRow ? -1 : undefined}
            className={
              dataset === 'all' && !desktopTabRow
                ? 'jp-dataset-tab jp-dataset-tab-all jp-dataset-tab-active'
                : 'jp-dataset-tab jp-dataset-tab-all'
            }
            onClick={() => onSelect('all')}
          >
            All
          </button>
          <button
            type="button"
            className="jp-menu-chevron-btn"
            aria-label="Choose category"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-controls={menuOpen ? menuId : undefined}
            onClick={() => setMenuOpen((open) => !open)}
          />
        </div>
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
  )
}