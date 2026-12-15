'use client'

import Link from 'next/link'
import {useEffect, useRef, useState} from 'react'

type Props = {
  threeD: boolean
  onChangeThreeD: (next: boolean) => void
  /** When true, MapLibre zoom buttons are hidden via CSS (`data-hide-zoom`). */
  hideZoom?: boolean
}

export function MapControlStack({threeD, onChangeThreeD, hideZoom}: Props) {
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
    <div
      className="pointer-events-auto flex flex-col items-end gap-2"
      data-hide-zoom={hideZoom ? 'true' : undefined}
    >
      <button
        type="button"
        onClick={() => onChangeThreeD(!threeD)}
        aria-pressed={threeD}
        aria-label={threeD ? 'Switch to flat map' : 'Switch to 3D terrain'}
        className={`tv-press flex h-11 min-w-[3.5rem] items-center justify-center rounded-full px-4 text-[15px] font-semibold tv-glass-1 ${
          threeD ? 'bg-white text-[#111]' : 'text-white'
        }`}
      >
        3D
      </button>
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label="More"
          className="tv-press tv-glass-1 flex h-11 w-11 items-center justify-center rounded-full text-[20px] font-semibold leading-none text-white"
        >
          ⋯
        </button>
        {menuOpen ? (
          <div
            role="menu"
            className="tv-glass-2 absolute right-0 top-[calc(100%+8px)] z-30 min-w-[200px] overflow-hidden rounded-2xl py-1"
          >
            <Link
              role="menuitem"
              href="/droneclips"
              className="flex min-h-11 items-center px-4 text-[15px] text-white hover:bg-white/10"
              onClick={() => setMenuOpen(false)}
            >
              Video compressor
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  )
}