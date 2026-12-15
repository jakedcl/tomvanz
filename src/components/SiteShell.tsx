'use client'

import {usePathname} from 'next/navigation'
import {useEffect} from 'react'
import {SiteHeader} from './SiteHeader'

type Props = {
  name: string
  children: React.ReactNode
}

// Vercel prerenders "/" with the route segment "index", so the server sees "/index".
const MAP_PATHS = new Set(['/', '/index', '/map'])

export function SiteShell({name, children}: Props) {
  const pathname = usePathname()
  const isMap = MAP_PATHS.has(pathname)

  useEffect(() => {
    document.documentElement.classList.toggle('tv-map-page', isMap)
    return () => document.documentElement.classList.remove('tv-map-page')
  }, [isMap])

  if (isMap) {
    return <div className="relative h-dvh w-full overflow-hidden bg-[#0a0a0b]">{children}</div>
  }

  return (
    <div className="flex h-dvh flex-col bg-[#0a0a0b] text-white">
      <SiteHeader name={name} slim />
      <div className="relative min-h-0 flex-1">{children}</div>
    </div>
  )
}