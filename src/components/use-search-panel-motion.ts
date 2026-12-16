import {useEffect, useState} from 'react'

import {useMediaQuery} from '@/lib/use-media-query'

export type SearchPanelMotion = 'enter' | 'open' | 'exit'

export const SEARCH_PANEL_MS = 280

/** Keeps the panel mounted through exit so CSS transitions can finish. */
export function useSearchPanelMotion(searchOpen: boolean): {visible: boolean; motion: SearchPanelMotion} {
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [mounted, setMounted] = useState(searchOpen)
  const [motion, setMotion] = useState<SearchPanelMotion>(searchOpen ? 'open' : 'exit')

  useEffect(() => {
    if (reduceMotion) {
      setMounted(searchOpen)
      setMotion(searchOpen ? 'open' : 'exit')
      return
    }

    if (searchOpen) {
      setMounted(true)
      setMotion('enter')
      let inner = 0
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setMotion('open'))
      })
      return () => {
        cancelAnimationFrame(outer)
        cancelAnimationFrame(inner)
      }
    }

    setMotion('exit')
    const done = window.setTimeout(() => setMounted(false), SEARCH_PANEL_MS)
    return () => window.clearTimeout(done)
  }, [searchOpen, reduceMotion])

  const visible = reduceMotion ? searchOpen : mounted
  const motionOut: SearchPanelMotion = reduceMotion ? (searchOpen ? 'open' : 'exit') : motion

  return {visible, motion: motionOut}
}