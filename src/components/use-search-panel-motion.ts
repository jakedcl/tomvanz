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
      const id = window.setTimeout(() => {
        setMounted(searchOpen)
        setMotion(searchOpen ? 'open' : 'exit')
      }, 0)
      return () => window.clearTimeout(id)
    }

    if (searchOpen) {
      let inner = 0
      const id = window.setTimeout(() => {
        setMounted(true)
        setMotion('enter')
        inner = requestAnimationFrame(() => {
          requestAnimationFrame(() => setMotion('open'))
        })
      }, 0)
      return () => {
        window.clearTimeout(id)
        cancelAnimationFrame(inner)
      }
    }

    let done = 0
    const id = window.setTimeout(() => {
      setMotion('exit')
      done = window.setTimeout(() => setMounted(false), SEARCH_PANEL_MS)
    }, 0)
    return () => {
      window.clearTimeout(id)
      window.clearTimeout(done)
    }
  }, [searchOpen, reduceMotion])

  const visible = reduceMotion ? searchOpen : mounted
  const motionOut: SearchPanelMotion = reduceMotion ? (searchOpen ? 'open' : 'exit') : motion

  return {visible, motion: motionOut}
}