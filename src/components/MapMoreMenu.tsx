'use client'

import Link from 'next/link'
import {useEffect, useRef, useState} from 'react'

/** ⋯ overflow menu (Video compressor, etc.) — lives in the top bar, not the map control stack. */
export function MapMoreMenu() {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [menuOpen])

  return (
    <div ref={menuRef} className={`relative shrink-0 ${menuOpen ? 'z-[100]' : ''}`}>
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        aria-label="More"
        className="tv-press flex h-11 w-11 items-center justify-center rounded-full text-[20px] font-semibold leading-none text-white md:min-w-11"
      >
        ⋯
      </button>
      {menuOpen ? (
        <div
          role="menu"
          className="tv-glass-2 absolute right-0 top-[calc(100%+8px)] z-50 min-w-[200px] overflow-hidden rounded-2xl py-1"
        >
          <Link
            role="menuitem"
            href="/droneclips"
            className="flex min-h-11 items-center px-4 text-[15px] text-white hover:bg-white/10"
            onClick={() => setMenuOpen(false)}
          >
            Video compressor
          </Link>
          <Link
            role="menuitem"
            href="/admin"
            className="flex min-h-11 items-center px-4 text-[15px] text-white hover:bg-white/10"
            onClick={() => setMenuOpen(false)}
          >
            Admin
          </Link>
        </div>
      ) : null}
    </div>
  )
}