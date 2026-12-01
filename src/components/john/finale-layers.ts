import type {ExpressionSpecification, GeoJSONSource, Map as MapLibreMap} from 'maplibre-gl'

const IMAGERY_LAYERS = ['imagery-base', 'imagery-mid', 'imagery'] as const
const ROUTE_FINALE = 'route-finale'
const ROUTE_GLOW_WIDE = 'route-glow-wide'
const ROUTE_GLOW = 'route-glow'

const PATRIOT_GRADIENT = [
  'interpolate',
  ['linear'],
  ['line-progress'],
  0,
  '#dc2626',
  0.25,
  '#ffffff',
  0.5,
  '#2563eb',
  0.75,
  '#ffffff',
  1,
  '#dc2626',
] as ExpressionSpecification

export const JOHN_FIT_PADDING = {top: 70, left: 50, right: 50, bottom: 210} as const

export function setImageryDimmed(map: MapLibreMap, dimmed: boolean) {
  for (const id of IMAGERY_LAYERS) {
    if (!map.getLayer(id)) continue
    map.setPaintProperty(id, 'raster-brightness-min', dimmed ? 0.2 : 0)
    map.setPaintProperty(id, 'raster-brightness-max', dimmed ? 0.65 : 1)
    map.setPaintProperty(id, 'raster-opacity', dimmed ? 0.88 : 1)
  }
}

export function setDriveProgressVisible(map: MapLibreMap, visible: boolean) {
  for (const id of ['done-old', 'done-new', 'route-line']) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none')
  }
}

export function ensureFinaleRouteLayers(map: MapLibreMap, coords: [number, number][]) {
  if (!map.getSource(ROUTE_FINALE)) {
    map.addSource(ROUTE_FINALE, {
      type: 'geojson',
      lineMetrics: true,
      data: {type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: coords}},
    })
    map.addLayer({
      id: ROUTE_GLOW_WIDE,
      type: 'line',
      source: ROUTE_FINALE,
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {
        'line-gradient': PATRIOT_GRADIENT,
        'line-width': 18,
        'line-blur': 8,
        'line-opacity': 0.55,
      },
    })
    map.addLayer({
      id: ROUTE_GLOW,
      type: 'line',
      source: ROUTE_FINALE,
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {
        'line-gradient': PATRIOT_GRADIENT,
        'line-width': 5,
        'line-opacity': 0.95,
      },
    })
  } else {
    ;(map.getSource(ROUTE_FINALE) as GeoJSONSource).setData({
      type: 'Feature',
      properties: {},
      geometry: {type: 'LineString', coordinates: coords},
    })
  }
  for (const id of [ROUTE_GLOW_WIDE, ROUTE_GLOW]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible')
  }
}

export function hideFinaleRouteLayers(map: MapLibreMap) {
  for (const id of [ROUTE_GLOW_WIDE, ROUTE_GLOW]) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'none')
  }
}