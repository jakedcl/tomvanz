'use client'

import {useDismissibleOpen} from '@/components/john-pay/money-api-dropdown'
import {useCallback, useEffect, useId, useRef, useState} from 'react'

type SortOption<T extends string> = {
  id: T
  label: string
}

type MoneyApiSortSelectProps<T extends string> = {
  id: string
  value: T
  options: SortOption<T>[]
  onChange: (value: T) => void
  ariaLabel: string
}

export function MoneyApiSortSelect<T extends string>({
  id,
  value,
  options,
  onChange,
  ariaLabel,
}: MoneyApiSortSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [highlightIndex, setHighlightIndex] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  useDismissibleOpen(open, setOpen, rootRef)

  const activeIndex = options.findIndex((o) => o.id === value)
  const activeLabel = options[activeIndex]?.label ?? options[0]?.label ?? ''

  useEffect(() => {
    if (!open) return
    listRef.current?.focus()
  }, [open])

  const toggleOpen = () => {
    setOpen((wasOpen) => {
      if (!wasOpen) setHighlightIndex(activeIndex >= 0 ? activeIndex : 0)
      return !wasOpen
    })
  }

  useEffect(() => {
    if (!open || !listRef.current) return
    const node = listRef.current.querySelector<HTMLElement>(
      `[data-sort-option-index="${highlightIndex}"]`,
    )
    node?.scrollIntoView({block: 'nearest'})
  }, [open, highlightIndex])

  const returnFocusToTrigger = useCallback(() => {
    requestAnimationFrame(() => triggerRef.current?.focus())
  }, [])

  const pick = useCallback(
    (next: T, returnFocus = false) => {
      onChange(next)
      setOpen(false)
      if (returnFocus) returnFocusToTrigger()
    },
    [onChange, returnFocusToTrigger],
  )

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) setHighlightIndex(activeIndex >= 0 ? activeIndex : 0)
      setOpen(true)
    }
  }

  const onListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      returnFocusToTrigger()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlightIndex((i) => Math.min(i + 1, options.length - 1))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlightIndex((i) => Math.max(i - 1, 0))
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const option = options[highlightIndex]
      if (option) pick(option.id, true)
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setHighlightIndex(0)
    }
    if (event.key === 'End') {
      event.preventDefault()
      setHighlightIndex(options.length - 1)
    }
  }

  return (
    <div ref={rootRef} className="jp-sort-dropdown">
      <button
        ref={triggerRef}
        type="button"
        id={id}
        className="jp-sort-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${ariaLabel}: ${activeLabel}`}
        onClick={toggleOpen}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="jp-sort-trigger-prefix" aria-hidden>
          Sort
        </span>
        <span className="jp-sort-trigger-value">{activeLabel}</span>
      </button>
      {open ? (
        <div
          id={menuId}
          ref={listRef}
          className="jp-menu-panel jp-sort-panel"
          role="listbox"
          aria-label={ariaLabel}
          tabIndex={-1}
          onKeyDown={onListKeyDown}
        >
          {options.map((option, index) => {
            const selected = option.id === value
            const highlighted = index === highlightIndex
            return (
              <button
                key={option.id}
                type="button"
                role="option"
                data-sort-option-index={index}
                aria-selected={selected}
                className={
                  selected
                    ? 'jp-menu-item jp-menu-item-active jp-sort-option'
                    : highlighted
                      ? 'jp-menu-item jp-sort-option jp-sort-option-highlighted'
                      : 'jp-menu-item jp-sort-option'
                }
                onMouseEnter={() => setHighlightIndex(index)}
                onClick={() => pick(option.id)}
              >
                <span className="jp-menu-item-label">{option.label}</span>
                {selected ? (
                  <span className="jp-sort-option-check" aria-hidden>
                    ✓
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}