import {useEffect, useState} from 'react'

/** True after the client has mounted; keeps SSR and the first hydration pass aligned. */
export function useClientHydrated() {
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => setHydrated(true), [])
  return hydrated
}