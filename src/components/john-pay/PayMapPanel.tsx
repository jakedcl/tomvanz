'use client'

import {humanizeLabel} from '@/components/john-pay/display'
import {SourceLine} from '@/components/john-pay/SourceLine'
import {mapJobSelectOptions} from '@/components/john-pay/map-job-options'
import {formatSalaryCount, formatUsd, formatUsdShort} from '@/components/john-pay/format'
import type {DatasetFilter} from '@/lib/john-pay/unified-search-logic'
import type {JohnPayMapLayers, NycPayrollRow, PayCitiesMap, PayCityRecord} from '@/lib/john-pay/types'
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  Popup,
} from 'maplibre-gl'
import type {ExpressionSpecification, GeoJSONSource, MapLayerMouseEvent} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import '@/lib/maplibre-worker'
import {
  computeMapColorScale,
  maplibreSequentialColor,
  maplibreZoomOpacity,
  maplibreZoomOpacityBls,
  maplibreZoomRadius,
  maplibreZoomRadiusBls,
} from '@/lib/john-pay/map-color-scale'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'

const DARK_STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'

const SOURCE_ID = 'jp-map-points'
const LAYER_ID = 'jp-map-circles'

const JUMP_REGIONS: {id: string; label: string; bounds: LngLatBounds}[] = [
  {id: 'us', label: 'U.S.', bounds: new LngLatBounds([-125, 24], [-66, 50])},
  {id: 'nyc', label: 'NYC', bounds: new LngLatBounds([-74.6, 40.4], [-73.4, 41.0])},
  {id: 'bay', label: 'Bay Area', bounds: new LngLatBounds([-123.2, 36.9], [-121.5, 38.3])},
]

const NYC_BOUNDS = JUMP_REGIONS.find((r) => r.id === 'nyc')!.bounds
const US_BOUNDS = JUMP_REGIONS[0]!.bounds

function publishMapViewport(canvas: HTMLDivElement | null, map: MapLibreMap) {
  if (!canvas) return
  const center = map.getCenter()
  canvas.dataset.mapZoom = String(Math.round(map.getZoom() * 10) / 10)
  canvas.dataset.mapLat = String(Math.round(center.lat * 100) / 100)
}

function fitMapToDataset(map: MapLibreMap, ds: DatasetFilter, canvas: HTMLDivElement | null) {
  const publish = () => publishMapViewport(canvas, map)
  if (ds === 'nyc') {
    map.fitBounds(NYC_BOUNDS, {padding: 48, duration: 700, maxZoom: 10})
    map.once('moveend', publish)
    return
  }
  if (ds === 'federal') return
  if (ds === 'zip') {
    map.fitBounds(US_BOUNDS, {padding: 40, duration: 500, maxZoom: 4.5})
    map.once('moveend', publish)
    return
  }
  map.fitBounds(US_BOUNDS, {padding: 48, duration: 500, maxZoom: ds === 'all' ? 4.2 : 5})
  map.once('moveend', publish)
}

type MapSourceKind = 'h1b' | 'nonprofit' | 'nyc' | 'bls' | 'irs-zip'

type MapFeatureProps = {
  id: string
  label: string
  source: MapSourceKind
  weight: number
  median: number
  p25?: number
  p75?: number
  metroId?: string
  badge?: string
  placeLine?: string
  tooltipValue?: string
}

type CityPointFeature = {
  type: 'Feature'
  geometry: {type: 'Point'; coordinates: [number, number]}
  properties: MapFeatureProps
}

type CityFeatureCollection = {
  type: 'FeatureCollection'
  features: CityPointFeature[]
}

type H1bFilter =
  | {mode: 'all'}
  | {mode: 'company'; companyId: string; companyName: string}
  | {mode: 'job'; roleKey: string; jobTitle: string}

export type ZipMapMetric = 'avgAgi' | 'medianRent' | 'medianHomeValue'

type Props = {
  dataset: DatasetFilter
  citiesMap: PayCitiesMap
  mapLayers: JohnPayMapLayers
  companyOptions: {id: string; name: string}[]
  jobOptions: {key: string; title: string; filings: number}[]
  blsJobOptions: {key: string; title: string}[]
  nycRows: NycPayrollRow[]
  nycFiscalYear: number
  onOpenCompany: (id: string) => void
  onOpenJob: (detailKey: string) => void
  onOpenNyc: (detailKey: string) => void
  onOpenNonprofit: (ein: string) => void
  onOpenZip: (zipId: string) => void
  onSwitchToList: () => void
}

function h1bFeatures(cities: PayCityRecord[], filter: H1bFilter): CityPointFeature[] {
  const feats: CityPointFeature[] = []
  for (const c of cities) {
    let filings = c.filings
    let median = c.median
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
        source: 'h1b',
        weight: filings,
        median,
        p25: c.p25,
        p75: c.p75,
        metroId: c.metroId,
        badge: 'H-1B',
        placeLine: c.label,
        tooltipValue: median > 0 ? formatUsd(median) : undefined,
      },
    })
  }
  return feats
}

function zipMetricValue(
  p: NonNullable<JohnPayMapLayers['irsZip']>['points'][number],
  metric: ZipMapMetric,
): number {
  if (metric === 'medianRent') return p.medianRent ?? 0
  if (metric === 'medianHomeValue') return p.medianHomeValue ?? 0
  return p.avgAgi
}

function zipMetricShort(metric: ZipMapMetric): string {
  if (metric === 'medianRent') return 'Median monthly rent'
  if (metric === 'medianHomeValue') return 'Median home value'
  return 'Average AGI'
}

function zipMetricSource(metric: ZipMapMetric, taxYear: number): string {
  if (metric === 'avgAgi') return `IRS SOI ${taxYear}`
  return 'Census ACS 2024'
}

function buildFeatures(
  dataset: DatasetFilter,
  citiesMap: PayCitiesMap,
  mapLayers: JohnPayMapLayers,
  h1bFilter: H1bFilter,
  blsOccupationKey: string,
  zipMetric: ZipMapMetric,
): CityPointFeature[] {
  if (dataset === 'federal') return []

  if (dataset === 'zip') {
    const points = mapLayers.irsZip?.points ?? []
    const feats: CityPointFeature[] = []
    for (const p of points) {
      const metricVal = zipMetricValue(p, zipMetric)
      if (metricVal <= 0) continue
      const placeLine = p.state ? `ZIP ${p.zip} · ${p.state}` : `ZIP ${p.zip}`
      feats.push({
        type: 'Feature',
        geometry: {type: 'Point', coordinates: [p.lng, p.lat]},
        properties: {
          id: p.zip,
          label: placeLine,
          source: 'irs-zip',
          weight: Math.sqrt(p.returns),
          median: metricVal,
          badge: 'IRS',
          placeLine,
          tooltipValue: formatUsd(metricVal),
        },
      })
    }
    return feats
  }

  if (dataset === 'job') {
    const points = mapLayers.bls.pointsByOccupationKey[blsOccupationKey] ?? []
    return points.map((p) => ({
      type: 'Feature',
      geometry: {type: 'Point', coordinates: [p.lng, p.lat]},
      properties: {
        id: `bls:${blsOccupationKey}:${p.metroId}`,
        label: p.label,
        source: 'bls',
        weight: p.employment ?? 100,
        median: p.median,
        p25: p.p25 ?? undefined,
        p75: p.p75 ?? undefined,
        metroId: p.metroId,
        badge: 'BLS',
        placeLine: p.label,
        tooltipValue: formatUsd(p.median),
      },
    }))
  }

  if (dataset === 'nonprofit') {
    const feats: CityPointFeature[] = []
    for (const c of mapLayers.nonprofitCities) {
      const withOfficer = c.nonprofits.filter((n) => (n.compnsatncurrofcr ?? 0) > 0)
      if (!withOfficer.length) continue
      const median =
        withOfficer.reduce((s, n) => s + (n.compnsatncurrofcr ?? 0), 0) / withOfficer.length
      feats.push({
        type: 'Feature',
        geometry: {type: 'Point', coordinates: [c.lng, c.lat]},
        properties: {
          id: c.id,
          label: c.label,
          source: 'nonprofit',
          weight: withOfficer.length * 40,
          median,
          badge: '990',
          placeLine: c.label,
          tooltipValue: `Officer comp avg ${formatUsd(median)}`,
        },
      })
    }
    return feats
  }

  if (dataset === 'nyc') {
    const p = mapLayers.nyc
    return [
      {
        type: 'Feature',
        geometry: {type: 'Point', coordinates: [p.lng, p.lat]},
        properties: {
          id: 'nyc-payroll',
          label: p.label,
          source: 'nyc',
          weight: 800,
          median: 0,
          badge: 'NYC',
        },
      },
    ]
  }

  return h1bFeatures(citiesMap.cities, h1bFilter)
}

export function PayMapPanel({
  dataset,
  citiesMap,
  mapLayers,
  companyOptions,
  jobOptions,
  blsJobOptions,
  nycRows,
  nycFiscalYear,
  onOpenCompany,
  onOpenJob,
  onOpenNyc,
  onOpenNonprofit,
  onOpenZip,
  onSwitchToList,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const popupRef = useRef<Popup | null>(null)
  const citiesById = useMemo(
    () => Object.fromEntries(citiesMap.cities.map((c) => [c.id, c])),
    [citiesMap.cities],
  )
  const nonprofitByCityId = useMemo(
    () => Object.fromEntries(mapLayers.nonprofitCities.map((c) => [c.id, c])),
    [mapLayers.nonprofitCities],
  )

  const defaultBlsKey = useMemo(() => {
    const hit =
      blsJobOptions.find((o) => /software developers/i.test(o.title)) ??
      blsJobOptions.find((o) => mapLayers.bls.pointsByOccupationKey[o.key]?.length) ??
      blsJobOptions[0]
    return hit?.key ?? ''
  }, [blsJobOptions, mapLayers.bls.pointsByOccupationKey])

  const [h1bFilter, setH1bFilter] = useState<H1bFilter>({mode: 'all'})
  const [zipMetric, setZipMetric] = useState<ZipMapMetric>('avgAgi')
  const [blsOccupationKey, setBlsOccupationKey] = useState(defaultBlsKey)
  const [selected, setSelected] = useState<MapFeatureProps | null>(null)
  const [nycSearch, setNycSearch] = useState('')
  const [nycSort, setNycSort] = useState<'total' | 'base' | 'title'>('total')
  const datasetRef = useRef(dataset)
  useEffect(() => {
    datasetRef.current = dataset
  }, [dataset])

  const flyToDataset = useCallback((map: MapLibreMap, ds: DatasetFilter) => {
    fitMapToDataset(map, ds, containerRef.current)
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const run = () => flyToDataset(map, dataset)
    if (map.loaded()) {
      run()
      return
    }
    map.once('load', run)
  }, [dataset, flyToDataset])

  const jobSelectOptions = useMemo(() => mapJobSelectOptions(jobOptions), [jobOptions])

  const features = useMemo(
    () => buildFeatures(dataset, citiesMap, mapLayers, h1bFilter, blsOccupationKey, zipMetric),
    [dataset, citiesMap, mapLayers, h1bFilter, blsOccupationKey, zipMetric],
  )

  const geojson = useMemo((): CityFeatureCollection => ({type: 'FeatureCollection', features}), [features])

  const taxYear = mapLayers.irsZip?.taxYear ?? 2023

  const mapMetricCopy = useMemo(() => {
    if (dataset === 'zip') {
      return {
        title: `${zipMetricShort(zipMetric)} by ZIP code`,
        subtitle: `Each dot is one ZIP tabulation area · ${zipMetricSource(zipMetric, taxYear)}`,
        formatMedian: formatUsd,
      }
    }
    if (dataset === 'job') {
      const occ =
        humanizeLabel(blsJobOptions.find((j) => j.key === blsOccupationKey)?.title ?? 'Occupation')
      return {
        title: `BLS median wage by metro · ${occ}`,
        subtitle: 'Each dot is a metro area · lighter = lower pay, brighter = higher',
        formatMedian: formatUsd,
      }
    }
    if (dataset === 'nonprofit') {
      return {
        title: 'Nonprofit officer comp by HQ city',
        subtitle: 'Each dot is a city · color = average officer compensation (orgs without officer pay excluded)',
        formatMedian: formatUsd,
      }
    }
    if (dataset === 'nyc') {
      return {
        title: 'NYC municipal payroll (single city)',
        subtitle: 'Tap the point to browse FY titles in the inspector',
        formatMedian: formatUsd,
      }
    }
    if (dataset === 'all') {
      return {
        title: 'H-1B median base pay by worksite city',
        subtitle:
          'All-tab map shows H-1B only · use Jobs, ZIP, Nonprofits, or NY/NJ tabs for other layers',
        formatMedian: formatUsd,
      }
    }
    return {
      title: 'H-1B median base pay by worksite city',
      subtitle: 'Each dot is a city · DOL certified H-1B LCAs',
      formatMedian: formatUsd,
    }
  }, [dataset, zipMetric, taxYear, blsOccupationKey, blsJobOptions])

  const colorScale = useMemo(() => {
    const medians = features.map((f) => f.properties.median).filter((m) => m > 0)
    return computeMapColorScale(medians, mapMetricCopy.formatMedian)
  }, [features, mapMetricCopy.formatMedian])

  const applyMapPaint = useCallback(
    (map: MapLibreMap) => {
      if (!map.getLayer(LAYER_ID)) return
      const fallbackColor: ExpressionSpecification = [
        'case',
        ['<=', ['get', 'median'], 0],
        '#64748b',
        '#38bdf8',
      ]
      const colorExpr = colorScale ? maplibreSequentialColor(colorScale) : fallbackColor
      const radiusExpr = dataset === 'job' ? maplibreZoomRadiusBls() : maplibreZoomRadius()
      const opacityExpr = dataset === 'job' ? maplibreZoomOpacityBls() : maplibreZoomOpacity()
      map.setPaintProperty(LAYER_ID, 'circle-color', colorExpr)
      map.setPaintProperty(LAYER_ID, 'circle-radius', radiusExpr)
      map.setPaintProperty(LAYER_ID, 'circle-opacity', opacityExpr)
      map.setPaintProperty(LAYER_ID, 'circle-stroke-width', 1.25)
      map.setPaintProperty(LAYER_ID, 'circle-stroke-color', 'rgba(255,255,255,0.28)')
    },
    [colorScale, dataset],
  )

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
    map.addControl(new NavigationControl({showCompass: false}), 'top-left')
    map.addControl(new AttributionControl({compact: true}), 'bottom-left')
    mapRef.current = map
    popupRef.current = new Popup({closeButton: false, closeOnClick: false, className: 'jp-map-popup'})

    map.on('load', () => {
      map.addSource(SOURCE_ID, {type: 'geojson', data: geojson})
      map.addLayer({
        id: LAYER_ID,
        type: 'circle',
        source: SOURCE_ID,
        paint: {
          'circle-radius': maplibreZoomRadius(),
          'circle-color': '#38bdf8',
          'circle-opacity': maplibreZoomOpacity(),
          'circle-stroke-width': 1.25,
          'circle-stroke-color': 'rgba(255,255,255,0.28)',
        },
      })
      applyMapPaint(map)
      map.on('mousemove', LAYER_ID, (e: MapLayerMouseEvent) => {
        map.getCanvas().style.cursor = 'pointer'
        const f = e.features?.[0]
        if (!f || !popupRef.current) return
        const raw = f.properties as Record<string, string | number | undefined>
        const place = String(raw.placeLine ?? raw.label ?? '')
        const isZip = raw.source === 'irs-zip'
        const displayPlace = isZip ? place : humanizeLabel(place)
        const value =
          raw.tooltipValue != null
            ? String(raw.tooltipValue)
            : Number(raw.median) > 0
              ? formatUsd(Number(raw.median))
              : 'Tap for details'
        popupRef.current
          .setLngLat(e.lngLat)
          .setHTML(`<strong>${displayPlace}</strong><br/><span class="jp-tabular">${value}</span>`)
          .addTo(map)
      })
      map.on('mouseleave', LAYER_ID, () => {
        map.getCanvas().style.cursor = ''
        popupRef.current?.remove()
      })
      map.on('click', LAYER_ID, (e: MapLayerMouseEvent) => {
        const f = e.features?.[0]
        const raw = f?.properties as Record<string, string | number> | undefined
        if (!raw?.id) return
        setSelected({
          id: String(raw.id),
          label: String(raw.label ?? ''),
          source: raw.source as MapSourceKind,
          weight: Number(raw.weight) || 1,
          median: Number(raw.median) || 0,
          p25: raw.p25 != null ? Number(raw.p25) : undefined,
          p75: raw.p75 != null ? Number(raw.p75) : undefined,
          metroId: raw.metroId != null ? String(raw.metroId) : undefined,
          badge: raw.badge != null ? String(raw.badge) : undefined,
          placeLine: raw.placeLine != null ? String(raw.placeLine) : undefined,
          tooltipValue: raw.tooltipValue != null ? String(raw.tooltipValue) : undefined,
        })
      })
      flyToDataset(map, datasetRef.current)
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
    applyMapPaint(map)
  }, [applyGeojson, applyMapPaint, geojson])

  const selectedH1b = selected?.source === 'h1b' ? citiesById[selected.id] ?? null : null
  const selectedNonprofitCity =
    selected?.source === 'nonprofit'
      ? nonprofitByCityId[selected.id.startsWith('np:') ? selected.id.slice(3) : selected.id] ?? null
      : null

  const blsPoint =
    selected?.source === 'bls' && selected.metroId
      ? (mapLayers.bls.pointsByOccupationKey[blsOccupationKey] ?? []).find((p) => p.metroId === selected.metroId)
      : null

  const nycList = useMemo(() => {
    const q = nycSearch.trim().toLowerCase()
    let rows = nycRows
    if (q) {
      rows = rows.filter(
        (r) => r.title.toLowerCase().includes(q) || r.agency.toLowerCase().includes(q),
      )
    }
    rows = [...rows]
    rows.sort((a, b) => {
      if (nycSort === 'title') return a.title.localeCompare(b.title)
      if (nycSort === 'base') return b.avgBaseSalary - a.avgBaseSalary
      return (b.avgTotalPay ?? b.avgBaseSalary) - (a.avgTotalPay ?? a.avgBaseSalary)
    })
    return rows.slice(0, 80)
  }, [nycRows, nycSearch, nycSort])

  const h1bInspectorStats = useMemo(() => {
    if (!selectedH1b) return null
    let median = selectedH1b.median
    let filings = selectedH1b.filings
    if (h1bFilter.mode === 'company') {
      const row = selectedH1b.employerIndex.find(([id]) => id === h1bFilter.companyId)
      if (!row) return null
      filings = row[1]
      median = row[2]
    } else if (h1bFilter.mode === 'job') {
      const row = selectedH1b.roleIndex.find(
        ([key]) => key === h1bFilter.roleKey || key.toLowerCase() === h1bFilter.roleKey.toLowerCase(),
      )
      if (!row) return null
      filings = row[1]
      median = row[2]
    }
    return {median, filings}
  }, [selectedH1b, h1bFilter])

  const showH1bFilters = dataset === 'company' || dataset === 'all'

  const showIsland =
    dataset === 'nyc' ||
    selected?.source === 'nyc' ||
    (selected?.source === 'bls' && Boolean(blsPoint)) ||
    (selected?.source === 'nonprofit' && Boolean(selectedNonprofitCity)) ||
    selected?.source === 'irs-zip' ||
    Boolean(selectedH1b)

  if (dataset === 'federal') {
    return (
      <section className="jp-panel jp-map-panel">
        <h2 className="jp-panel-title jp-map-heading">Federal salaries (OPM)</h2>
        <div className="jp-map-federal-banner" role="status">
          <p>
            Federal OPM salaries are reported nationally by agency rather than by city.
          </p>
          <button type="button" className="jp-btn jp-map-list-cta" onClick={onSwitchToList}>
            Switch to List view
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="jp-panel jp-map-panel">
      <div className="jp-map-metric-head">
        <h2 className="jp-panel-title jp-map-heading">{mapMetricCopy.title}</h2>
        <p className="jp-map-metric-sub jp-muted">{mapMetricCopy.subtitle}</p>
      </div>
      <SourceLine>
        {dataset === 'job'
          ? 'Source: U.S. Bureau of Labor Statistics (OEWS) · metro medians'
          : dataset === 'nonprofit'
            ? `Source: IRS Form 990 via ProPublica · ${mapLayers.nonprofitCities.length} cities`
            : dataset === 'nyc'
              ? `Source: NYC Open Data · FY${nycFiscalYear}`
              : dataset === 'zip'
                ? `IRS SOI TY${mapLayers.irsZip?.taxYear ?? 2023} + Census ACS 2024 housing · ${(mapLayers.irsZip?.points.length ?? 0).toLocaleString('en-US')} ZIPs`
                : `Source: U.S. DOL H-1B worksite filings · ${citiesMap.cities.length.toLocaleString('en-US')} cities`}
      </SourceLine>

      <div className="jp-map-toolbar">
        {dataset === 'job' ? (
          <div className="jp-map-filters">
            <label className="jp-picker-label" htmlFor="jp-map-bls-job">
              BLS occupation
            </label>
            <select
              id="jp-map-bls-job"
              className="jp-select"
              value={blsOccupationKey}
              onChange={(e) => {
                setBlsOccupationKey(e.target.value)
                setSelected(null)
              }}
            >
              {blsJobOptions.map((j) => (
                <option key={j.key} value={j.key}>
                  {humanizeLabel(j.title)}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {showH1bFilters ? (
          <div className="jp-map-filters">
            <label className="jp-picker-label" htmlFor="jp-map-company">
              Filter by company
            </label>
            <select
              id="jp-map-company"
              className="jp-select"
              value={h1bFilter.mode === 'company' ? h1bFilter.companyId : ''}
              onChange={(e) => {
                const id = e.target.value
                if (!id) {
                  setH1bFilter({mode: 'all'})
                  return
                }
                const name = companyOptions.find((c) => c.id === id)?.name ?? id
                setH1bFilter({mode: 'company', companyId: id, companyName: name})
                setSelected(null)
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
              value={h1bFilter.mode === 'job' ? h1bFilter.roleKey : ''}
              onChange={(e) => {
                const key = e.target.value
                if (!key) {
                  setH1bFilter({mode: 'all'})
                  return
                }
                const title = jobSelectOptions.find((j) => j.key === key)?.label ?? key
                setH1bFilter({mode: 'job', roleKey: key, jobTitle: title})
                setSelected(null)
              }}
            >
              <option value="">All jobs</option>
              {jobSelectOptions.map((j) => (
                <option key={j.key} value={j.key}>
                  {j.label}
                </option>
              ))}
            </select>
            {h1bFilter.mode !== 'all' ? (
              <button type="button" className="jp-btn-quiet jp-map-clear" onClick={() => setH1bFilter({mode: 'all'})}>
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}

        {dataset === 'zip' ? (
          <div className="jp-map-filters">
            <label className="jp-picker-label" htmlFor="jp-map-zip-metric">
              Color ZIPs by
            </label>
            <select
              id="jp-map-zip-metric"
              className="jp-select"
              value={zipMetric}
              onChange={(e) => {
                setZipMetric(e.target.value as ZipMapMetric)
                setSelected(null)
              }}
            >
              <option value="avgAgi">Average AGI</option>
              <option value="medianRent">Median rent</option>
              <option value="medianHomeValue">Median home value</option>
            </select>
          </div>
        ) : null}

        {dataset === 'nyc' ? (
          <div className="jp-map-filters">
            <label className="jp-picker-label" htmlFor="jp-nyc-map-search">
              Search titles or agencies
            </label>
            <input
              id="jp-nyc-map-search"
              className="jp-input"
              value={nycSearch}
              onChange={(e) => setNycSearch(e.target.value)}
              placeholder="e.g. engineer, police"
            />
            <label className="jp-picker-label" htmlFor="jp-nyc-map-sort">
              Sort
            </label>
            <select
              id="jp-nyc-map-sort"
              className="jp-select"
              value={nycSort}
              onChange={(e) => setNycSort(e.target.value as typeof nycSort)}
            >
              <option value="total">Highest total pay</option>
              <option value="base">Highest base</option>
              <option value="title">Title A–Z</option>
            </select>
          </div>
        ) : null}

        {dataset === 'all' || dataset === 'company' || dataset === 'zip' ? (
          <div className="jp-map-jumps-scroll jp-scroll-hide" role="toolbar" aria-label="Map regions">
            {JUMP_REGIONS.map((r) => (
              <button
                key={r.id}
                type="button"
                className="jp-chip jp-map-jump"
                onClick={() =>
                  mapRef.current?.fitBounds(r.bounds, {
                    padding: 48,
                    duration: 700,
                    maxZoom: r.id === 'us' ? (dataset === 'zip' ? 4.5 : 5) : 10,
                  })
                }
              >
                {r.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {colorScale ? (
        <div className="jp-map-legend" role="group" aria-label="Color scale legend">
          <div className="jp-map-legend-bar" style={{background: colorScale.gradientCss}} />
          <div
            className="jp-map-legend-ticks"
            style={{gridTemplateColumns: `repeat(${colorScale.rangeLabels.length}, minmax(0, 1fr))`}}
          >
            {colorScale.rangeLabels.map((label) => (
              <span key={label} className="jp-tabular jp-legend-range">
                {label}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="jp-map-body">
        <div
          className="jp-map-canvas-wrap"
          data-map-detail-open={showIsland ? 'true' : undefined}
        >
          <div ref={containerRef} className="jp-map-canvas" role="application" aria-label="Interactive U.S. pay map" />
          {colorScale && !showIsland ? (
            <div className="jp-map-legend-float" aria-hidden="true">
              <span className="jp-map-legend-float-label">Low</span>
              <span className="jp-map-legend-float-bar" style={{background: colorScale.gradientCss}} />
              <span className="jp-map-legend-float-label">High</span>
            </div>
          ) : null}
          {showIsland ? (
            <aside className="jp-map-island" aria-live="polite">
          {dataset !== 'nyc' && selected?.source === 'bls' && blsPoint ? (
            <div className="jp-map-inspector">
              <div className="jp-map-inspector-head">
                <h3 className="jp-map-inspector-title">{humanizeLabel(blsPoint.label)}</h3>
                <span className="jp-result-badge">BLS</span>
                <button type="button" className="jp-map-close" aria-label="Close" onClick={() => setSelected(null)}>
                  ×
                </button>
              </div>
              <p className="jp-muted">{humanizeLabel(blsJobOptions.find((j) => j.key === blsOccupationKey)?.title ?? '')}</p>
              <p className="jp-hero-value jp-tabular">{formatUsd(blsPoint.median)}</p>
              <p className="jp-muted jp-tabular">
                {blsPoint.p25 != null && blsPoint.p75 != null
                  ? `Low ${formatUsdShort(blsPoint.p25)} · High ${formatUsdShort(blsPoint.p75)}`
                  : null}
                {blsPoint.employment != null ? ` · ${formatSalaryCount(blsPoint.employment)} jobs` : null}
              </p>
              <button type="button" className="jp-map-cta" onClick={() => onOpenJob(blsOccupationKey)}>
                View full job details →
              </button>
            </div>
          ) : null}

          {dataset !== 'nyc' && selected?.source === 'nonprofit' && selectedNonprofitCity ? (
            <div className="jp-map-inspector">
              <div className="jp-map-inspector-head">
                <h3 className="jp-map-inspector-title">{humanizeLabel(selectedNonprofitCity.label)}</h3>
                <span className="jp-result-badge">990</span>
                <button type="button" className="jp-map-close" aria-label="Close" onClick={() => setSelected(null)}>
                  ×
                </button>
              </div>
              <ul className="jp-map-inspector-list">
                {selectedNonprofitCity.nonprofits.map((n) => (
                  <li key={n.ein}>
                    <strong>{humanizeLabel(n.name)}</strong>
                    <span className="jp-muted jp-tabular">
                      {n.totrevenue != null ? `Revenue ${formatUsd(n.totrevenue)}` : 'Revenue —'}
                      {n.compnsatncurrofcr != null ? ` · Officers ${formatUsd(n.compnsatncurrofcr)}` : ''}
                    </span>
                    <button type="button" className="jp-map-cta" onClick={() => onOpenNonprofit(String(n.ein))}>
                      Open nonprofit detail →
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {selected?.source === 'irs-zip' ? (
            <div className="jp-map-inspector">
              <div className="jp-map-inspector-head">
                <h3 className="jp-map-inspector-title">ZIP {selected.id}</h3>
                <span className="jp-result-badge">IRS</span>
                <button type="button" className="jp-map-close" aria-label="Close" onClick={() => setSelected(null)}>
                  ×
                </button>
              </div>
              <p className="jp-muted jp-tabular">{selected.placeLine ?? selected.label}</p>
              <p className="jp-hero-label">{zipMetricShort(zipMetric)}</p>
              <p className="jp-hero-value jp-tabular">{formatUsd(selected.median)}</p>
              <p className="jp-muted jp-tabular jp-map-metric-source">
                {zipMetricSource(zipMetric, taxYear)}
              </p>
              <button type="button" className="jp-map-cta" onClick={() => onOpenZip(selected.id)}>
                Open ZIP income detail →
              </button>
            </div>
          ) : null}

          {dataset === 'nyc' || selected?.source === 'nyc' ? (
            <div className="jp-map-inspector">
              <div className="jp-map-inspector-head">
                <h3 className="jp-map-inspector-title">NYC titles</h3>
                <span className="jp-result-badge">NYC</span>
                {selected?.source === 'nyc' ? (
                  <button type="button" className="jp-map-close" aria-label="Close" onClick={() => setSelected(null)}>
                    ×
                  </button>
                ) : null}
              </div>
              <ul className="jp-map-inspector-list jp-map-nyc-list">
                {nycList.map((r) => (
                  <li key={`${r.agency}::${r.title}`}>
                    <strong>{r.title}</strong>
                    <span className="jp-muted">{humanizeLabel(r.agency)}</span>
                    <span className="jp-tabular">
                      Base {formatUsd(r.avgBaseSalary)}
                      {r.avgOvertime != null ? ` · OT ${formatUsd(r.avgOvertime)}` : ''}
                      {r.avgTotalPay != null ? ` · Total ${formatUsd(r.avgTotalPay)}` : ''}
                    </span>
                    <button
                      type="button"
                      className="jp-map-cta"
                      onClick={() => onOpenNyc(`${r.agency}::${r.title}`)}
                    >
                      Open payroll detail →
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {dataset !== 'nyc' && selectedH1b ? (
            <div className="jp-map-inspector">
              <div className="jp-map-inspector-head">
                <h3 className="jp-map-inspector-title">{humanizeLabel(selectedH1b.label)}</h3>
                <span className="jp-result-badge">H-1B</span>
                <button type="button" className="jp-map-close" aria-label="Close city details" onClick={() => setSelected(null)}>
                  ×
                </button>
              </div>
              <p className="jp-hero-label">Typical base pay</p>
              <p className="jp-hero-value jp-tabular">
                {formatUsd(h1bInspectorStats?.median ?? selectedH1b.median)}
              </p>
              <p className="jp-muted jp-tabular">
                Usual range {formatUsdShort(selectedH1b.p25)}–{formatUsdShort(selectedH1b.p75)} ·{' '}
                {formatSalaryCount(h1bInspectorStats?.filings ?? selectedH1b.filings)}
              </p>
              <p className="jp-field-label">Top employers in this city</p>
              <ul className="jp-map-inspector-list">
                {selectedH1b.topEmployers.map((e) => {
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
          ) : null}
            </aside>
          ) : (
            <p className="jp-map-hint jp-muted">Tap a point for pay details</p>
          )}
        </div>
      </div>
    </section>
  )
}