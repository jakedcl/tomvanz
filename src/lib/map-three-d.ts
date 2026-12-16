import type {Map as MapLibreMap} from 'maplibre-gl'

export const DEM_SOURCE_ID = 'terrain-dem'
export const TILT_PITCH = 62
export const TERRAIN_EXAGGERATION = 1.4
/** Mapzen Terrarium tiles on AWS are only published through z15; MapLibre overzooms above that. */
export const TERRAIN_DEM_MAX_ZOOM = 15

const DEFAULT_DEM =
  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

export type ApplyThreeDOptions = {
  /** Ease to the usual flat-map tilt when switching on (off during an active flyover follow). */
  tilt?: boolean
  /** Keep the current bearing when going flat (heading-up follow in 2D flyover). */
  preserveBearing?: boolean
  /** Ease pitch to 0 when switching off (off while flyover follow drives pitch via jumpTo). */
  animatePitch?: boolean
  demTiles?: string
  demMaxZoom?: number
  exaggeration?: number
}

/**
 * Turn 3D terrain on or off. The elevation source is only added the first time it's needed.
 */
export function applyThreeD(map: MapLibreMap, on: boolean, options: ApplyThreeDOptions = {}) {
  const {
    tilt = true,
    preserveBearing = false,
    animatePitch = true,
    demTiles = DEFAULT_DEM,
    demMaxZoom = TERRAIN_DEM_MAX_ZOOM,
    exaggeration = TERRAIN_EXAGGERATION,
  } = options
  if (on) {
    if (!map.getSource(DEM_SOURCE_ID)) {
      map.addSource(DEM_SOURCE_ID, {
        type: 'raster-dem',
        tiles: [demTiles],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: demMaxZoom,
        attribution: 'Terrain: Mapzen, Tilezen, USGS, NASA SRTM and others',
      })
    }
    map.setMaxPitch(80)
    map.setTerrain({source: DEM_SOURCE_ID, exaggeration})
    map.setSky({
      'sky-color': '#8fb8e8',
      'horizon-color': '#dbe9f6',
      'fog-color': '#e8eef4',
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.7,
      'fog-ground-blend': 0.2,
    })
    if (tilt) map.easeTo({pitch: TILT_PITCH, duration: 900})
  } else {
    map.easeTo({
      ...(animatePitch ? {pitch: 0} : {}),
      ...(preserveBearing ? {} : {bearing: 0}),
      duration: 700,
    })
    map.once('moveend', () => {
      map.setTerrain(null)
      map.setMaxPitch(60)
    })
  }
}