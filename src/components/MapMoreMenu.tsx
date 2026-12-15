'use client'

import Link from 'next/link'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from 'react'
import {createPortal} from 'react-dom'
import {useMounted} from '@/lib/use-mounted'

type Props = {
  onOpenChange?: (open: boolean) => void
}

function MenuPanel({
  onClose,
  className,
  style,
  panelRef,
}: {
  onClose: () => void
  className?: string
  style?: CSSProperties
  panelRef?: Ref<HTMLDivElement>
}) {
  return (
    <div
      ref={panelRef}
      role="menu"
      className={`tv-glass-2 min-w-[200px] overflow-hidden rounded-2xl py-1 ${className ?? ''}`}
      style={style}
    >
      <Link
        role="menuitem"
        href="/droneclips"
        className="flex min-h-11 items-center px-4 text-[15px] text-white hover:bg-white/10"
        onClick={onClose}
      >
        Video compressor
      </Link>
      <Link
        role="menuitem"
        href="/admin"
        className="flex min-h-11 items-center px-4 text-[15px] text-white hover:bg-white/10"
        onClick={onClose}
      >
        Admin
      </Link>
    </div>
  )
}

/** ⋯ overflow menu (Video compressor, etc.) — lives in the top bar, not the map control stack. */
export function MapMoreMenu({onOpenChange}: Props) {
  const [menuOpen, setMenuOpenState] = useState(false)
  const setMenuOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setMenuOpenState((prev) => {
        const value = typeof next === 'function' ? next(prev) : next
        onOpenChange?.(value)
        return value
      })
    },
    [onOpenChange],
  )
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const portalRef = useRef<HTMLDivElement | null>(null)
  const mounted = useMounted()
  const [portalPos, setPortalPos] = useState<{top: number; right: number} | null>(null)

  useLayoutEffect(() => {
    if (!menuOpen || !buttonRef.current) {
      setPortalPos(null)
      return
    }
    const update = () => {
      const rect = buttonRef.current!.getBoundingClientRect()
      setPortalPos({top: rect.bottom + 8, right: window.innerWidth - rect.right})
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: MouseEvent) => {
      const target = event.target as Node
      if (buttonRef.current?.contains(target)) return
      if (portalRef.current?.contains(target)) return
      setMenuOpen(false)
    }
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [menuOpen, setMenuOpen])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [menuOpen, setMenuOpen])

  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="More"
        className="tv-press flex h-10 w-10 items-center justify-center rounded-full text-[18px] font-semibold leading-none text-white md:h-11 md:w-11 md:text-[20px] md:min-w-11"
      >
        ⋯
      </button>
      {menuOpen && mounted && portalPos
        ? createPortal(
            <MenuPanel
              panelRef={portalRef}
              onClose={closeMenu}
              className="fixed z-[200]"
              style={{top: portalPos.top, right: portalPos.right}}
            />,
            document.body,
          )
        : null}
    </div>
  )
}