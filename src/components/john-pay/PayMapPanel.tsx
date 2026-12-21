'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {mapJobSelectOptions} from '@/components/john-pay/map-job-options'
import {formatSalaryCount, formatUsd, formatUsdShort} from '@/components/john-pay/format'
import {metroById} from '@/lib/john-pay/bls-series'
import {medianFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import {adjustNominalPay, formatColHint, rppForMetro} from '@/lib/john-pay/col-adjust'
import type {BeaRppSnapshot, PayCitiesMap, PayCityRecord} from '@/lib/john-pay/types'
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
} from 'maplibre-gl'
import type {GeoJSONSource, MapLayerMouseEvent} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/lib/maplibre-worker'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'

const DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

const SOURCE_ID = 'jp-cities'
const LAYER_ID = 'jp-cities-circles'

const JUMP_REGIONS: {id: string; label: string; bounds: LngLatBounds}[] = [
  {id: 'us', label: 'U.S.', bounds: new LngLatBounds([-125, 24], [-66, 50])},
  {
    id: 'bay',
    label: 'Bay Area',
    bounds: new LngLatBounds([-123.2, 36.9], [-121.5, 38.3]),
  },
  {id: 'nyc', label: 'NYC', bounds: new LngLatBounds([-74.6, 40.4], [-73.4, 41.0])},
  {id: 'sea', label: 'Seattle', bounds: new LngLatBounds([-122.8, 47.3], [-121.9, 47.8])},
  {id: 'austin', label: 'Austin', bounds: new LngLatBounds([-98.2, 30.0], [-97.4, 30.6])},
  {id: 'bos', label: 'Boston', bounds: new LngLatBounds([-71.4, 42.2], [-70.9, 42.5])},
]

type CityPointFeature = {
  type: 'Feature'
  geometry: {type: 'Point'; coordinates: [number, number]}
  properties: MapFeatureProps
}

type CityFeatureCollection = {
  type: 'FeatureCollection'
  features: CityPointFeature[]
}

type MapFilter =
  | {mode: 'all'}
  | {mode: 'company'; companyId: string; companyName: string}
  | {mode: 'job'; roleKey: string; jobTitle: string}

type MapFeatureProps = {
  id: string
  label: string
  filings: number
  median: number
  p25: number
  p75: number
  metroId?: string
}

type Props = {
  citiesMap: PayCitiesMap
  companyOptions: {id: string; name: string}[]
  jobOptions: {key: string; title: string; filings: number}[]
  onOpenCompany: (id: string) => void
  bea?: BeaRppSnapshot | null
  colAdjusted?: boolean
  onColAdjusted?: (v: boolean) => void
}

function displayMedian(
  median: number,
  metroId: string | undefined,
  bea: BeaRppSnapshot | null | undefined,
  colAdjusted: boolean,
) {
  if (!colAdjusted || !bea || !metroId) return median
  const rpp = rppForMetro(bea, metroId)
  return adjustNominalPay(median, rpp) ?? median
}

function filteredPoints(
  cities: PayCityRecord[],
  filter: MapFilter,
  bea: BeaRppSnapshot | null | undefined,
  colAdjusted: boolean,
) {
  const feats: CityPointFeature[] = []
  for (const c of cities) {
    let filings = c.filings
    let median = c.median
    const p25 = c.p25
    const p75 = c.p75
    if (filter.mode === 'company') {
      const row = c.employerIndex.find(([id]) => id === filter.companyId)
      if (!row) continue
      filings = row[1]
      median = row[2]
    } else if (filter.mode === 'job') {
      const row = c.roleIndex.find(
        ([key]) => key === filter.roleKey || key.toLowerCase() === filter.roleKey.toLowerCase(),
      )
      if (!row) continue
      filings = row[1]
      median = row[2]
    }
    if (filings < 1) continue
    median = displayMedian(median, c.metroId, bea, colAdjusted)
    feats.push({
      type: 'Feature',
      geometry: {type: 'Point', coordinates: [c.lng, c.lat]},
      properties: {
        id: c.id,
        label: c.label,
        filings,
        median,
        p25,
        p75,
        metroId: c.metroId,
      },
    })
  }
  return feats
}

export function PayMapPanel({
  citiesMap,
  companyOptions,
  jobOptions,
  onOpenCompany,
  bea = null,
  colAdjusted = false,
  onColAdjusted,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const popupRef = useRef<Popup | null>(null)
  const citiesById = useMemo(
    () => Object.fromEntries(citiesMap.cities.map((c) => [c.id, c])),
    [citiesMap.cities],
  )

  const [filter, setFilter] = useState<MapFilter>({mode: 'all'})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = selectedId ? citiesById[selectedId] ?? null : null
  const colRef = useRef(colAdjusted)
  useEffect(() => {
    colRef.current = colAdjusted
  }, [colAdjusted])

  const jobSelectOptions = useMemo(() => mapJobSelectOptions(jobOptions), [jobOptions])

  const features = useMemo(
    () => filteredPoints(citiesMap.cities, filter, bea, colAdjusted),
    [citiesMap.cities, filter, bea, colAdjusted],
  )

  const geojson = useMemo((): CityFeatureCollection => ({type: 'FeatureCollection', features}), [features])

  const applyGeojson = useCallback((map: MapLibreMap) => {
    const src = map.getSource(SOURCE_ID) as GeoJSONSource | undefined
    if (src) src.setData(geojson)
  }, [geojson])

  useEffect(() => {
    const node = containerRef.current
    if (!node || mapRef.current) return

    const map = new MapLibreMap({
      container: node,
      style: DARK_STYLE,
      center: [-98.5, 39.5],
      zoom: 3.4,
      minZoom: 2.5,
      maxZoom: 12,
      attributionControl: false,
    })
    map.addControl(new NavigationControl({showCompass: false}), 'top-right')
    map.addControl(new AttributionControl({compact: true}), 'bottom-right')
    mapRef.current = map
    popupRef.current = new Popup({closeButton: false, closeOnClick: false, className: 'jp-map-popup'})

    map.on('load', () => {
      map.addSource(SOURCE_ID, {type: 'geojson', data: geojson})
      map.addLayer({
        id: LAYER_ID,
        type: 'circle',
        source: SOURCE_ID,
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['get', 'filings'],
            5,
            5,
            50,
            10,
            200,
            16,
            800,
            24,
            2000,
            32,
          ],
          'circle-color': [
            'interpolate',
            ['linear'],
            ['get', 'median'],
            70_000,
            '#2dd4bf',
            110_000,
            '#22d3ee',
            145_000,
            '#fbbf24',
            180_000,
            '#fb923c',
            220_000,
            '#f472b6',
          ],
          'circle-opacity': 0.88,
          'circle-stroke-width': 2,
          'circle-stroke-color': 'rgba(255,255,255,0.45)',
        },
      })
      map.on('mousemove', LAYER_ID, (e: MapLayerMouseEvent) => {
        map.getCanvas().style.cursor = 'pointer'
        const f = e.features?.[0]
        if (!f || !popupRef.current) return
        const p = f.properties as MapFeatureProps
        popupRef.current
          .setLngLat(e.lngLat)
          .setHTML(
            `<strong>${humanizeLabel(p.label)}</strong><br/>Typical ${formatUsd(p.median)}${colRef.current ? ' (COL-adj)' : ''} · ${formatSalaryCount(p.filings)}`,
          )
          .addTo(map)
      })
      map.on('mouseleave', LAYER_ID, () => {
        map.getCanvas().style.cursor = ''
        popupRef.current?.remove()
      })
      map.on('click', LAYER_ID, (e: MapLayerMouseEvent) => {
        const f = e.features?.[0]
        const id = (f?.properties as MapFeatureProps | undefined)?.id
        if (id) setSelectedId(id)
      })
    })

    return () => {
      popupRef.current?.remove()
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- map instance is created once
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !map.isStyleLoaded()) return
    applyGeojson(map)
  }, [applyGeojson, geojson])

  const flyBounds = (bounds: LngLatBounds) => {
    mapRef.current?.fitBounds(bounds, {padding: 48, duration: 700, maxZoom: 10})
  }

  const displayEmployers = selected?.topEmployers ?? []
  const displayRoles = selected?.topRoles ?? []

  const localAvgLine =
    selected?.metroId && displayRoles[0]
      ? (() => {
          const m = medianFromSnapshot(displayRoles[0].soc, selected.metroId!)
          const area = metroById(selected.metroId)?.label ?? 'this area'
          if (m == null) return null
          return `Typical ${humanizeLabel(displayRoles[0].title)} pay in ${area}: ${formatUsd(m)}`
        })()
      : null

  const cityCount = citiesMap.cities.length

  const inspectorMedian = useMemo(() => {
    if (!selected) return null
    let median = selected.median
    let filings = selected.filings
    if (filter.mode === 'company') {
      const row = selected.employerIndex.find(([id]) => id === filter.companyId)
      if (!row) return null
      filings = row[1]
      median = row[2]
    } else if (filter.mode === 'job') {
      const row = selected.roleIndex.find(
        ([key]) => key === filter.roleKey || key.toLowerCase() === filter.roleKey.toLowerCase(),
      )
      if (!row) return null
      filings = row[1]
      median = row[2]
    }
    return {
      median: displayMedian(median, selected.metroId, bea, colAdjusted),
      filings,
      rpp: colAdjusted && selected.metroId ? rppForMetro(bea, selected.metroId) : null,
    }
  }, [selected, filter, bea, colAdjusted])

  return (
    <section className="jp-panel jp-map-panel">
      <h2 className="jp-panel-title jp-map-heading">H-1B pay by city</h2>
      <SourceLine>
        Source: U.S. DOL H-1B worksite filings · {cityCount.toLocaleString('en-US')} U.S. cities
      </SourceLine>
      <div className="jp-map-toolbar">
        <div className="jp-map-filters">
          <label className="jp-picker-label" htmlFor="jp-map-company">
            Filter by company
          </label>
          <select
            id="jp-map-company"
            className="jp-select"
            value={filter.mode === 'company' ? filter.companyId : ''}
            onChange={(e) => {
              const id = e.target.value
              if (!id) {
                setFilter({mode: 'all'})
                return
              }
              const name = companyOptions.find((c) => c.id === id)?.name ?? id
              setFilter({mode: 'company', companyId: id, companyName: name})
              setSelectedId(null)
            }}
          >
            <option value="">All companies</option>
            {companyOptions.slice(0, 120).map((c) => (
              <option key={c.id} value={c.id}>
                {humanizeLabel(c.name)}
              </option>
            ))}
          </select>
          <label className="jp-picker-label" htmlFor="jp-map-job">
            Filter by job
          </label>
          <select
            id="jp-map-job"
            className="jp-select"
            value={filter.mode === 'job' ? filter.roleKey : ''}
            onChange={(e) => {
              const key = e.target.value
              if (!key) {
                setFilter({mode: 'all'})
                return
              }
              const title = jobSelectOptions.find((j) => j.key === key)?.label ?? key
              setFilter({mode: 'job', roleKey: key, jobTitle: title})
              setSelectedId(null)
            }}
          >
            <option value="">All jobs</option>
            {jobSelectOptions.map((j) => (
              <option key={j.key} value={j.key}>
                {j.label}
              </option>
            ))}
          </select>
          {filter.mode !== 'all' ? (
            <button type="button" className="jp-btn-quiet jp-map-clear" onClick={() => setFilter({mode: 'all'})}>
              Clear filters
            </button>
          ) : null}
          {onColAdjusted ? (
            <label className="jp-col-toggle jp-map-col">
              <input
                type="checkbox"
                checked={colAdjusted}
                onChange={(e) => onColAdjusted(e.target.checked)}
              />
              <span>Cost-of-living adjusted</span>
            </label>
          ) : null}
        </div>
        <div className="jp-map-jumps-scroll jp-scroll-hide" role="toolbar" aria-label="Map regions">
          {JUMP_REGIONS.map((r) => (
            <button key={r.id} type="button" className="jp-chip jp-map-jump" onClick={() => flyBounds(r.bounds)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="jp-map-body">
        <div className="jp-map-canvas-wrap">
          <div ref={containerRef} className="jp-map-canvas" role="application" aria-label="Interactive U.S. pay map" />
        </div>
        <aside className="jp-map-side">
          {selected ? (
            <div className="jp-map-inspector">
              <div className="jp-map-inspector-head">
                <h3 className="jp-map-inspector-title">{humanizeLabel(selected.label)}</h3>
                <button
                  type="button"
                  className="jp-map-close"
                  aria-label="Close city details"
                  onClick={() => setSelectedId(null)}
                >
                  ×
                </button>
              </div>
              <p className="jp-hero-label">
                Typical base pay
                {inspectorMedian?.rpp != null ? ` · ${formatColHint(inspectorMedian.rpp)}` : ''}
              </p>
              <p className="jp-hero-value jp-tabular">{formatUsd(inspectorMedian?.median ?? selected.median)}</p>
              <p className="jp-muted jp-tabular">
                Usual range {formatUsdShort(selected.p25)}–{formatUsdShort(selected.p75)} ·{' '}
                {formatSalaryCount(inspectorMedian?.filings ?? selected.filings)}
              </p>
              {localAvgLine ? <p className="jp-muted jp-map-local-avg">{localAvgLine}</p> : null}
              <p className="jp-field-label">Top employers in this city</p>
              <ul className="jp-map-inspector-list">
                {displayEmployers.map((e) => {
                  const name = humanizeLabel(e.name)
                  return (
                    <li key={e.id}>
                      <span className="jp-muted jp-tabular">
                        {formatUsd(e.median)} · {formatSalaryCount(e.filings)}
                      </span>
                      <button type="button" className="jp-map-cta" onClick={() => onOpenCompany(e.id)}>
                        View all {name} roles →
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : (
            <p className="jp-map-prompt jp-muted">Tap a city on the map to see typical pay and who hires there.</p>
          )}
        </aside>
      </div>
    </section>
  )
}