import {useSyncExternalStore} from 'react'

/** True after hydration on the client; false on the server (matches the first client hydrate pass). */
export function useClientHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
}