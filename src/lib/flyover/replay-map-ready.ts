import type {Map as MapLibreMap, PaddingOptions} from 'maplibre-gl'
import {LngLatBounds} from 'maplibre-gl'
export type ReplayPrefetchOptions = {
  timeoutMs?: number
  /** After the last idle, wait this long before treating tiles as settled. */
  quietMs?: number
  padding?: PaddingOptions
  maxZoom?: number
  /** Skip camera motion (prefers-reduced-motion). */
  instant?: boolean
}

const DEFAULT_TIMEOUT_MS = 8000
const DEFAULT_QUIET_MS = 280
const DEFAULT_MAX_ZOOM = 16.2

/** Bounds from a list of [lng, lat] pairs. */
export function boundsFromCoords(coords: [number, number][]): LngLatBounds | null {
  if (coords.length < 2) return null
  const bounds = new LngLatBounds()
  for (const [lng, lat] of coords) bounds.extend([lng, lat])
  return bounds.isEmpty() ? null : bounds
}

/**
 * Nudge the camera so imagery and terrain tiles for this flight load before replay. Does not chase the marker —
 * only frames the path at a moderate zoom.
 */
export function prefetchReplayArea(
  map: MapLibreMap,
  bounds: LngLatBounds,
  options: ReplayPrefetchOptions = {},
): Promise<void> {
  const {timeoutMs = DEFAULT_TIMEOUT_MS, padding = 48, maxZoom = DEFAULT_MAX_ZOOM, instant = false} = options
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      map.off('moveend', onMoveEnd)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(finish, timeoutMs)
    const onMoveEnd = () => finish()
    map.once('moveend', onMoveEnd)
    map.fitBounds(bounds, {
      padding,
      absolutePadding: true,
      maxZoom,
      duration: instant ? 0 : 700,
      essential: true,
    })
  })
}

/**
 * Wait until the style has loaded and the map has gone quiet (plus a short settle). Always finishes within
 * `timeoutMs` so replay never hangs.
 */
export function waitForMapReplayReady(
  map: MapLibreMap,
  sampleLngLat: [number, number] | null,
  options: ReplayPrefetchOptions = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const quietMs = options.quietMs ?? DEFAULT_QUIET_MS

  return new Promise((resolve) => {
    let settled = false
    let quietTimer: ReturnType<typeof setTimeout> | null = null

    const finish = () => {
      if (settled) return
      settled = true
      map.off('idle', onIdle)
      if (quietTimer) clearTimeout(quietTimer)
      clearTimeout(hardTimeout)
      resolve()
    }

    const terrainOk = () => {
      if (!map.getTerrain()) return true
      if (!sampleLngLat) return true
      const h = map.queryTerrainElevation(sampleLngLat)
      return h != null && Number.isFinite(h)
    }

    const onIdle = () => {
      if (!map.isStyleLoaded()) return
      if (!terrainOk()) return
      if (quietTimer) clearTimeout(quietTimer)
      quietTimer = setTimeout(finish, quietMs)
    }

    const hardTimeout = setTimeout(finish, timeoutMs)
    map.on('idle', onIdle)
    onIdle()
  })
}