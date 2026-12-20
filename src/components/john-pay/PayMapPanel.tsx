'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {mapJobSelectOptions} from '@/components/john-pay/map-job-options'
import {formatUsd, formatUsdShort} from '@/components/john-pay/format'
import {metroById} from '@/lib/john-pay/bls-series'
import {medianFromSnapshot} from '@/lib/john-pay/bls-snapshot'
import type {PayCitiesMap, PayCityRecord} from '@/lib/john-pay/types'
import {LngLatBounds, Map as MapLibreMap, NavigationControl, Popup} from 'maplibre-gl'
import type {GeoJSONSource, MapLayerMouseEvent} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/lib/maplibre-worker'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'

const DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

const SOURCE_ID = 'jp-cities'
const LAYER_ID = 'jp-cities-circles'

const JUMP_REGIONS: {id: string; label: string; bounds: LngLatBounds}[] = [
  {id: 'us', label: 'All U.S.', bounds: new LngLatBounds([-125, 24], [-66, 50])},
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
}

function filteredPoints(cities: PayCityRecord[], filter: MapFilter) {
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

export function PayMapPanel({citiesMap, companyOptions, jobOptions, onOpenCompany}: Props) {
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

  const jobSelectOptions = useMemo(() => mapJobSelectOptions(jobOptions), [jobOptions])

  const features = useMemo(
    () => filteredPoints(citiesMap.cities, filter),
    [citiesMap.cities, filter],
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
      attributionControl: {compact: true},
    })
    map.addControl(new NavigationControl({showCompass: false}), 'bottom-right')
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
            `<strong>${p.label}</strong><br/>Median ${formatUsd(p.median)} · ${p.filings.toLocaleString('en-US')} filings`,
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
  const blsMetroMedian =
    selected?.metroId && displayRoles[0]?.soc
      ? medianFromSnapshot(displayRoles[0].soc, selected.metroId)
      : selected?.metroId
        ? medianFromSnapshot('15-1252.00', selected.metroId)
        : null

  return (
    <section className="jp-panel jp-map-panel">
      <div className="jp-map-toolbar">
        <h2 className="jp-panel-title jp-map-title">H-1B worksite map</h2>
        <p className="jp-muted jp-map-sub">
          {features.length.toLocaleString('en-US')} cities on map · teal → amber → coral = higher median · size = filings
        </p>
        <div className="jp-map-filters">
          <label className="jp-field-label" htmlFor="jp-map-company">
            Company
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
          <label className="jp-field-label" htmlFor="jp-map-job">
            Role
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
            <option value="">All roles</option>
            {jobSelectOptions.map((j) => (
              <option key={j.key} value={j.key}>
                {j.label}
              </option>
            ))}
          </select>
          {filter.mode !== 'all' ? (
            <button type="button" className="jp-btn-secondary jp-map-clear" onClick={() => setFilter({mode: 'all'})}>
              Clear filters
            </button>
          ) : null}
        </div>
        <div className="jp-map-jumps-scroll" role="toolbar" aria-label="Map regions">
          {JUMP_REGIONS.map((r) => (
            <button key={r.id} type="button" className="jp-chip jp-map-jump" onClick={() => flyBounds(r.bounds)}>
              {r.label}
            </button>
          ))}
        </div>
        <div className="jp-map-legend" aria-hidden>
          <span className="jp-legend-swatch jp-legend-low" />
          <span className="jp-muted">Lower pay</span>
          <span className="jp-legend-swatch jp-legend-mid" />
          <span className="jp-legend-swatch jp-legend-high" />
          <span className="jp-muted">Higher pay</span>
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
              <p className="jp-stat-value jp-stat-value-lg jp-tabular">{formatUsd(selected.median)}</p>
              <p className="jp-muted jp-tabular">
                {selected.filings.toLocaleString('en-US')} filings · {formatUsdShort(selected.p25)} –{' '}
                {formatUsdShort(selected.p75)}
              </p>
              {selected.metroId ? (
                <p className="jp-muted">
                  BLS metro ({metroById(selected.metroId)?.label ?? selected.metroId}
                  {blsMetroMedian != null ? ` · SWE ${formatUsd(blsMetroMedian)}` : ''})
                </p>
              ) : null}
              <p className="jp-field-label">Top companies here</p>
              <ul className="jp-map-inspector-list">
                {displayEmployers.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="jp-map-link" onClick={() => onOpenCompany(e.id)}>
                      {humanizeLabel(e.name)}
                    </button>
                    <span className="jp-muted jp-tabular">
                      {formatUsd(e.median)} · {e.filings} filings
                    </span>
                  </li>
                ))}
              </ul>
              <p className="jp-field-label">Top roles here</p>
              <ul className="jp-map-inspector-list">
                {displayRoles.map((r) => (
                  <li key={`${r.soc}-${r.title}`}>
                    <span className="jp-overlap-title">{humanizeLabel(r.title)}</span>
                    <span className="jp-muted jp-tabular">
                      {formatUsd(r.median)} · {r.filings} filings
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="jp-map-prompt jp-muted">
              Click any city bubble to inspect pay, BLS benchmark, and top employers in that worksite.
            </p>
          )}
        </aside>
      </div>
    </section>
  )
}