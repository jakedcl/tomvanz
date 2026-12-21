'use client'

import {buildPublicLookups, mergePublicBundles} from '@/lib/john-pay/build-public-lookups'
import type {
  JohnPayManifest,
  JohnPayMapChunk,
  JohnPayPublicBundle,
  JohnPayTabChunk,
} from '@/lib/john-pay/john-pay-bundle'
import {JOHN_PAY_DATA_BASE} from '@/lib/john-pay/john-pay-bundle'
import type {PublicLookups} from '@/lib/john-pay/public-lookups'
import type {DatasetFilter} from '@/lib/john-pay/unified-search-logic'
import type {
  IrsZipIncomeRow,
  JohnPayIndex,
  JohnPayMapLayers,
  PayCitiesMap,
  SportsContractRow,
  UnifiedSearchIndex,
  UnifiedSearchRecord,
} from '@/lib/john-pay/types'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'

export type {PublicLookups}

const chunkCache = new Map<string, unknown>()

async function fetchJson<T>(url: string): Promise<T> {
  const cached = chunkCache.get(url)
  if (cached) return cached as T
  const res = await fetch(url, {credentials: 'same-origin'})
  if (!res.ok) throw new Error(`Failed to load ${url} (${res.status})`)
  const data = (await res.json()) as T
  chunkCache.set(url, data)
  return data
}

const emptyIndex: JohnPayIndex = {
  meta: {
    dol: {fiscalYear: 0, quarter: 0, sourceUrl: '', label: ''},
    filters: {
      caseStatus: '',
      fullTimeOnly: true,
      annualSalaryRange: [0, 0],
      description: '',
    },
    generatedAt: '',
    employerCount: 0,
  },
  search: {companies: [], jobs: []},
  starterChips: {companies: [], jobs: []},
  employers: [],
}

const emptyCitiesMap: PayCitiesMap = {
  meta: {
    generatedAt: '',
    geocodeSource: '',
    uniqueWorksiteCities: 0,
    geocodedCities: 0,
    mappedCities: 0,
    filingRowsInMap: 0,
  },
  cities: [],
}

const emptyMapLayers: JohnPayMapLayers = {
  generatedAt: '',
  geocodeSource: '',
  metros: [],
  bls: {occupations: [], pointsByOccupationKey: {}},
  nonprofitCities: [],
  nyc: {lat: 0, lng: 0, label: ''},
}

export function useJohnPayChunks() {
  const [manifest, setManifest] = useState<JohnPayManifest | null>(null)
  const [manifestError, setManifestError] = useState<string | null>(null)
  const [index, setIndex] = useState<JohnPayIndex>(emptyIndex)
  const [indexLoading, setIndexLoading] = useState(false)
  const [tabBundles, setTabBundles] = useState<Partial<JohnPayPublicBundle>[]>([])
  const [tabRecordsById, setTabRecordsById] = useState<Partial<Record<DatasetFilter, UnifiedSearchRecord[]>>>({})
  const [allRecords, setAllRecords] = useState<UnifiedSearchRecord[] | null>(null)
  const [allLoading, setAllLoading] = useState(false)
  const [tabLoading, setTabLoading] = useState<DatasetFilter | null>(null)
  const [mapChunk, setMapChunk] = useState<JohnPayMapChunk | null>(null)
  const [mapLoading, setMapLoading] = useState(false)
  const [zipSlimRows, setZipSlimRows] = useState<IrsZipIncomeRow[] | null>(null)
  const [zipLoading, setZipLoading] = useState(false)
  const [sportsSlimRows, setSportsSlimRows] = useState<SportsContractRow[] | null>(null)
  const [sportsLoading, setSportsLoading] = useState(false)

  const loadingTabs = useRef(new Set<DatasetFilter>())

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const m = await fetchJson<JohnPayManifest>(`${JOHN_PAY_DATA_BASE}/manifest.json`)
        if (cancelled) return
        setManifest(m)
        setIndexLoading(true)
        const loaded = await fetchJson<JohnPayIndex>(`${JOHN_PAY_DATA_BASE}/${m.index}`)
        if (!cancelled) setIndex(loaded)
      } catch (err) {
        if (!cancelled) setManifestError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!cancelled) setIndexLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const mergedBundle = useMemo(() => mergePublicBundles(tabBundles), [tabBundles])

  const loadTabChunk = useCallback(
    async (tab: DatasetFilter) => {
      if (!manifest || tab === 'all') return
      if (tabRecordsById[tab]) return
      if (loadingTabs.current.has(tab)) return
      loadingTabs.current.add(tab)
      setTabLoading(tab)
      try {
        const rel = manifest.tabs[tab]
        if (!rel) return
        const chunk = await fetchJson<JohnPayTabChunk>(`${JOHN_PAY_DATA_BASE}/${rel}`)
        setTabRecordsById((prev) => ({...prev, [tab]: chunk.records}))
        if (chunk.bundle) setTabBundles((prev) => [...prev, chunk.bundle!])
      } finally {
        loadingTabs.current.delete(tab)
        setTabLoading((cur: DatasetFilter | null) => (cur === tab ? null : cur))
      }
    },
    [manifest, tabRecordsById],
  )

  const ensureAllRecords = useCallback(async () => {
    if (!manifest || allRecords) return
    setAllLoading(true)
    try {
      const chunk = await fetchJson<{records: UnifiedSearchRecord[]}>(
        `${JOHN_PAY_DATA_BASE}/${manifest.allRecords}`,
      )
      setAllRecords(chunk.records)
    } finally {
      setAllLoading(false)
    }
  }, [manifest, allRecords])

  const ensureMap = useCallback(async () => {
    if (!manifest || mapChunk) return
    setMapLoading(true)
    try {
      const chunk = await fetchJson<JohnPayMapChunk>(`${JOHN_PAY_DATA_BASE}/${manifest.map}`)
      setMapChunk(chunk)
    } finally {
      setMapLoading(false)
    }
  }, [manifest, mapChunk])

  const ensureZip = useCallback(async () => {
    if (!manifest || zipSlimRows) return
    setZipLoading(true)
    try {
      const meta = await fetchJson<JohnPayPublicBundle['irsZip']>(
        `${JOHN_PAY_DATA_BASE}/${manifest.zipMeta}`,
      )
      const slim = await fetchJson<{rows: IrsZipIncomeRow[]}>(manifest.zipSlim)
      setZipSlimRows(slim.rows)
      setTabBundles((prev) => [...prev, {irsZip: meta}])
    } finally {
      setZipLoading(false)
    }
  }, [manifest, zipSlimRows])

  const ensureSports = useCallback(async () => {
    if (!manifest || sportsSlimRows) return
    setSportsLoading(true)
    try {
      const slim = await fetchJson<{rows: SportsContractRow[]}>(manifest.sportsSlim)
      setSportsSlimRows(slim.rows)
    } finally {
      setSportsLoading(false)
    }
  }, [manifest, sportsSlimRows])

  const publicBundle = useMemo((): JohnPayPublicBundle => {
    const pool = manifest?.home.pool ?? []
    const unified: UnifiedSearchIndex = {
      generatedAt: manifest?.generatedAt ?? '',
      sources: manifest?.sources ?? {},
      countsByKind: manifest?.countsByTab ?? {},
      records: allRecords ?? pool,
    }
    return {...mergedBundle, unified}
  }, [manifest, mergedBundle, allRecords])

  const lookups = useMemo(
    () => buildPublicLookups(publicBundle, zipSlimRows, sportsSlimRows),
    [publicBundle, zipSlimRows, sportsSlimRows],
  )

  const shellReady = manifest != null && index.employers.length > 0

  const indexSearch = mapChunk?.indexSearch ?? index.search

  return {
    manifest,
    manifestError,
    shellReady,
    index,
    indexLoading,
    allRecords,
    allLoading,
    tabRecordsById,
    tabLoading,
    loadTabChunk,
    ensureAllRecords,
    ensureMap,
    ensureZip,
    ensureSports,
    mapChunk,
    mapLoading,
    zipLoading,
    sportsLoading,
    zipSlimRows,
    sportsSlimRows,
    indexSearch,
    citiesMap: mapChunk?.citiesMap ?? emptyCitiesMap,
    mapLayers: mapChunk?.mapLayers ?? emptyMapLayers,
    publicBundle,
    lookups,
    homePool: manifest?.home.pool ?? [],
  }
}