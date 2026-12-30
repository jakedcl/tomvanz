import type {Map as MapLibreMap} from 'maplibre-gl'
import type {SelectedItem} from '@/lib/sanity/types'

/** Non-selected lines when a flight or route card is open. */
export const LINE_DIM_OPACITY = 0.42

const TRACK_CASING_FULL = 0.88
const FLIGHT_CASING_FULL = 1
const LINE_FADE_MS = 200

const LINE_TRANSITION = {duration: LINE_FADE_MS, delay: 0}

/** Value for `data-line-focus` on the map root (drives CSS on pins and badges). */
export function lineFocusKind(selected: SelectedItem | null): 'flight' | 'track' | null {
  if (selected?.kind === 'flight' || selected?.kind === 'track') return selected.kind
  return null
}

export function applyLineLayerTransitions(map: MapLibreMap, layerId: string) {
  if (!map.getLayer(layerId)) return
  map.setPaintProperty(layerId, 'line-opacity-transition', LINE_TRANSITION)
}

/** Highlight the open flight or route; dim every other line layer. */
export function syncLineSelectionStyle(map: MapLibreMap, selected: SelectedItem | null) {
  const focus = lineFocusKind(selected)
  const style = map.getStyle()
  for (const layer of style?.layers ?? []) {
    if (layer.id.startsWith('track-line-')) {
      const id = layer.id.slice('track-line-'.length)
      const on = focus === 'track' && selected?.id === id
      map.setPaintProperty(layer.id, 'line-width', on ? 4.5 : 2.5)
      map.setPaintProperty(layer.id, 'line-opacity', focus && !on ? LINE_DIM_OPACITY : 1)
    }
    if (layer.id.startsWith('track-casing-')) {
      const id = layer.id.slice('track-casing-'.length)
      const on = focus === 'track' && selected?.id === id
      map.setPaintProperty(
        layer.id,
        'line-opacity',
        focus && !on ? TRACK_CASING_FULL * LINE_DIM_OPACITY : TRACK_CASING_FULL,
      )
    }
    if (layer.id.startsWith('flight-line-')) {
      const id = layer.id.slice('flight-line-'.length)
      const on = focus === 'flight' && selected?.id === id
      map.setPaintProperty(layer.id, 'line-width', on ? 4.5 : 2.5)
      map.setPaintProperty(layer.id, 'line-opacity', focus && !on ? LINE_DIM_OPACITY : 1)
    }
    if (layer.id.startsWith('flight-casing-')) {
      const id = layer.id.slice('flight-casing-'.length)
      const on = focus === 'flight' && selected?.id === id
      map.setPaintProperty(
        layer.id,
        'line-opacity',
        focus && !on ? FLIGHT_CASING_FULL * LINE_DIM_OPACITY : FLIGHT_CASING_FULL,
      )
    }
  }
}