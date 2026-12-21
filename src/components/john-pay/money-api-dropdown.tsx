'use client'

import {useEffect, useId, useRef, useState, type ReactNode} from 'react'

export function useDismissibleOpen(
  open: boolean,
  setOpen: (value: boolean) => void,
  rootRef: React.RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
      }
    }
    const onPointer = (event: PointerEvent) => {
      const root = rootRef.current
      if (root && !root.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open, setOpen, rootRef])
}

type MoneyApiDropdownProps = {
  label: ReactNode
  children: ReactNode
  className?: string
  menuAriaLabel: string
}

/** Pill trigger + popover menu (Sources, etc.). */
export function MoneyApiDropdown({label, children, className, menuAriaLabel}: MoneyApiDropdownProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  useDismissibleOpen(open, setOpen, rootRef)

  return (
    <div ref={rootRef} className={className ? `jp-dropdown ${className}` : 'jp-dropdown'}>
      <button
        type="button"
        className="jp-menu-trigger"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      {open ? (
        <div id={menuId} className="jp-menu-panel" role="menu" aria-label={menuAriaLabel}>
          {children}
        </div>
      ) : null}
    </div>
  )
}