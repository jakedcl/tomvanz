/**
 * Build-time geocoded map layers for /john/pay (BLS metros, nonprofit HQ cities).
 * Run: node scripts/build-john-pay-map-layers.mjs
 */

import {createReadStream, existsSync, readFileSync} from 'node:fs'
import {readFile, writeFile} from 'node:fs/promises'
import path from 'node:path'
import {unzipSync} from 'fflate'
import {CACHE_DIR, METROS, OUT_DIR, ensureDirs, slugify, socToOcc} from './john-pay-ingest-common.mjs'

const METRO_GEO_NAME = {
  nyc: {city: 'New York', state: 'NY'},
  sf: {city: 'San Francisco', state: 'CA'},
  la: {city: 'Los Angeles', state: 'CA'},
  sea: {city: 'Seattle', state: 'WA'},
  austin: {city: 'Austin', state: 'TX'},
  chi: {city: 'Chicago', state: 'IL'},
  bos: {city: 'Boston', state: 'MA'},
  den: {city: 'Denver', state: 'CO'},
  atl: {city: 'Atlanta', state: 'GA'},
  dal: {city: 'Dallas', state: 'TX'},
}

function normalizeUsState(state) {
  return String(state || '')
    .toUpperCase()
    .trim()
    .slice(0, 2)
}

function placeLookupKey(name, state) {
  const n = String(name || '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/\s+(CITY|TOWN|VILLAGE|CDP|BOROUGH)$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  return `${n}|${normalizeUsState(state)}`
}

function cityMapId(city, state) {
  return `${city}-${state}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

async function loadGeonamesUsLookup() {
  const txtPath = path.join(CACHE_DIR, 'US.txt')
  if (!existsSync(txtPath)) {
    const {downloadFile} = await import('./john-pay-ingest-common.mjs')
    const zipPath = path.join(CACHE_DIR, 'US.zip')
    if (!existsSync(zipPath)) {
      console.log('Downloading GeoNames US…')
      await downloadFile('https://download.geonames.org/export/dump/US.zip', zipPath)
    }
    const files = unzipSync(new Uint8Array(readFileSync(zipPath)))
    const content = files['US.txt']
    if (!content) throw new Error('GeoNames US.zip missing US.txt')
    await writeFile(txtPath, content)
  }
  const text = await readFile(txtPath, 'utf8')
  const lookup = new Map()
  for (const line of text.split('\n')) {
    if (!line) continue
    const cols = line.split('\t')
    if (cols[8] !== 'US') continue
    if (cols[6] !== 'P') continue
    const lat = Number(cols[4])
    const lng = Number(cols[5])
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const name = cols[1]
    const state = cols[10]
    const pop = Number(cols[14]) || 0
    for (const key of [placeLookupKey(name, state), placeLookupKey(name.replace(/ city$/i, ''), state)]) {
      const prev = lookup.get(key)
      if (!prev || pop > prev.pop) lookup.set(key, {lat, lng, pop})
    }
  }
  return lookup
}

function geocodeCity(lookup, city, state) {
  const keys = [
    placeLookupKey(city, state),
    placeLookupKey(city.replace(/\s+City$/i, ''), state),
    placeLookupKey(city.replace(/^St[\s.]/i, 'Saint '), state),
    placeLookupKey(city.replace(/^Mt[\s.]/i, 'Mount '), state),
  ]
  for (const key of keys) {
    const hit = lookup.get(key)
    if (hit) return hit
  }
  return null
}

async function readJson(name) {
  return JSON.parse(await readFile(path.join(OUT_DIR, name), 'utf8'))
}

async function main() {
  await ensureDirs()
  const lookup = await loadGeonamesUsLookup()
  const bls = await readJson('bls-oews-snapshot.json')
  const nonprofitPay = await readJson('nonprofit-pay.json').catch(() => ({rows: []}))
  const batch2 = await readJson('federal-batch2.json').catch(() => null)

  const metros = []
  for (const m of METROS) {
    if (m.id === 'national') continue
    const q = METRO_GEO_NAME[m.id]
    if (!q) continue
    const geo = geocodeCity(lookup, q.city, q.state)
    if (!geo) {
      console.warn('Missing geocode for metro', m.id)
      continue
    }
    metros.push({id: m.id, label: m.label, lat: geo.lat, lng: geo.lng})
  }

  const metrosById = Object.fromEntries(metros.map((m) => [m.id, m]))

  const occupations = Object.values(bls.occupations ?? {})
    .map((o) => ({key: `${o.soc}::${o.title}`, soc: o.soc, title: o.title}))
    .sort((a, b) => a.title.localeCompare(b.title, 'en'))

  const pointsByOccupationKey = {}
  for (const occ of occupations) {
    const six = socToOcc(occ.soc)
    const points = []
    for (const metro of metros) {
      const wage = bls.wages?.[`${six}:${metro.id}`]
      if (!wage?.median) continue
      points.push({
        metroId: metro.id,
        label: metro.label,
        lat: metro.lat,
        lng: metro.lng,
        employment: wage.employment ?? null,
        p25: wage.p25 ?? null,
        median: wage.median,
        p75: wage.p75 ?? null,
      })
    }
    if (points.length) pointsByOccupationKey[occ.key] = points
  }

  const nonprofitByCity = new Map()
  for (const row of nonprofitPay.rows ?? []) {
    if (!row.city || !row.state) continue
    const geo = geocodeCity(lookup, row.city, row.state)
    if (!geo) continue
    const id = cityMapId(row.city, row.state)
    const label = `${row.city}, ${row.state}`
    let bucket = nonprofitByCity.get(id)
    if (!bucket) {
      bucket = {id, label, lat: geo.lat, lng: geo.lng, nonprofits: []}
      nonprofitByCity.set(id, bucket)
    }
    bucket.nonprofits.push({
      ein: row.ein,
      name: row.name,
      filingYear: row.filingYear ?? null,
      totrevenue: row.totrevenue ?? null,
      compnsatncurrofcr: row.compnsatncurrofcr ?? null,
      officerCompLabel: row.officerCompLabel,
    })
  }
  const nonprofitCities = [...nonprofitByCity.values()].sort(
    (a, b) => b.nonprofits.length - a.nonprofits.length,
  )

  const nycGeo = geocodeCity(lookup, 'New York', 'NY')
  if (!nycGeo) throw new Error('Could not geocode NYC anchor')

  const out = {
    generatedAt: new Date().toISOString(),
    geocodeSource: 'GeoNames US gazetteer (download.geonames.org, CC BY 4.0)',
    metros,
    bls: {occupations, pointsByOccupationKey},
    nonprofitCities,
    nyc: {lat: nycGeo.lat, lng: nycGeo.lng, label: 'New York City payroll'},
    metrosById,
  }
  const irsMeta = batch2?.irsZipMeta
  if (irsMeta?.mapSample?.length) {
    out.irsZip = {
      taxYear: irsMeta.taxYear ?? 2023,
      sourceUrl: irsMeta.sourceUrl,
      points: irsMeta.mapSample,
    }
  }

  const dest = path.join(OUT_DIR, 'map-layers.json')
  await writeFile(dest, JSON.stringify(out))
  console.log(
    `Wrote map-layers.json — ${metros.length} BLS metros, ${occupations.length} occupations, ${nonprofitCities.length} nonprofit cities`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})