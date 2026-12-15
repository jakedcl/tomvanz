import {useSyncExternalStore} from 'react'

/** False on the server and on the client's first hydration pass; true after commit. */
export function useMounted() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
}