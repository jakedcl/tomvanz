/**
 * Census ACS 5-Year (2024) ZCTA median rent & median home value for /john/pay ZIP join.
 * Prefers the official Census Data API; falls back to ACS Summary File table extracts (same estimates).
 */
import {createReadStream, existsSync} from 'node:fs'
import {mkdir, readFile, stat, writeFile} from 'node:fs/promises'
import {createInterface} from 'node:readline'
import path from 'node:path'

export const CENSUS_ACS_API_URL =
  'https://api.census.gov/data/2024/acs/acs5?get=NAME,B25064_001E,B25077_001E&for=zip%20code%20tabulation%20area:*'

const SUMMARY_RENT =
  'https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-b25064.dat'
const SUMMARY_VALUE =
  'https://www2.census.gov/programs-surveys/acs/summary_file/2024/table-based-SF/data/5YRData/acsdt5y2024-b25077.dat'

const SENTINEL = -666_666_666

function cleanEstimate(raw) {
  const n = Number(String(raw).replace(/,/g, '').trim())
  if (!Number.isFinite(n) || n <= 0 || n === SENTINEL) return null
  return Math.round(n)
}

function zctaFromGeoId(geoId) {
  const m = String(geoId).match(/860Z200US(\d{5})/)
  return m ? m[1] : null
}

async function parseSummaryZctaEstimates(url, valueCol, fetchUa, cacheDir) {
  const base = path.basename(url)
  const dest = path.join(cacheDir, base)
  if (!existsSync(dest)) {
    const res = await fetch(url, {headers: {'User-Agent': fetchUa}})
    if (!res.ok) throw new Error(`Census summary file HTTP ${res.status}: ${url}`)
    await writeFile(dest, Buffer.from(await res.arrayBuffer()))
  }
  const byZip = new Map()
  const rl = createInterface({input: createReadStream(dest, 'utf8'), crlfDelay: Infinity})
  let header = true
  for await (const line of rl) {
    if (header) {
      header = false
      continue
    }
    if (!line.startsWith('860Z200US')) continue
    const [geoId, est] = line.split('|')
    const zip = zctaFromGeoId(geoId)
    if (!zip) continue
    const val = cleanEstimate(est)
    if (val != null) byZip.set(zip, val)
  }
  return byZip
}

async function fetchViaApi(apiUrl, key, fetchUa) {
  const res = await fetch(`${apiUrl}&key=${key}`, {headers: {'User-Agent': fetchUa}})
  if (!res.ok) {
    throw new Error(`Census API HTTP ${res.status}`)
  }
  const rows = await res.json()
  if (!Array.isArray(rows) || rows.length < 2) {
    throw new Error('Census API returned unexpected payload')
  }
  const byZip = new Map()
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i]
    const zip = String(row[3] ?? '').padStart(5, '0')
    if (!/^\d{5}$/.test(zip)) continue
    const rent = cleanEstimate(row[1])
    const home = cleanEstimate(row[2])
    byZip.set(zip, {medianRent: rent, medianHomeValue: home})
  }
  return byZip
}

/**
 * @returns {Promise<Map<string, {medianRent: number | null, medianHomeValue: number | null}>>}
 */
export async function loadCensusZctaHousing({cacheDir, fetchUa}) {
  await mkdir(cacheDir, {recursive: true})
  const cachePath = path.join(cacheDir, 'census-acs-zcta-housing-2024.json')
  if (existsSync(cachePath)) {
    const st = await stat(cachePath)
    if (Date.now() - st.mtimeMs < 14 * 864e5) {
      const parsed = JSON.parse(await readFile(cachePath, 'utf8'))
      return new Map(Object.entries(parsed.rows ?? {}))
    }
  }

  const key = process.env.CENSUS_API_KEY?.trim()
  let byZip
  let source = 'census-api'
  if (key) {
    try {
      byZip = await fetchViaApi(CENSUS_ACS_API_URL, key, fetchUa)
      const probe = await fetch(`${CENSUS_ACS_API_URL}&key=${key}`, {method: 'HEAD', headers: {'User-Agent': fetchUa}})
      if (probe.status >= 400) console.warn('  census: API HEAD', probe.status)
    } catch (e) {
      console.warn('  census: API fetch failed, using ACS Summary File fallback:', e.message)
      byZip = null
    }
  } else {
    console.warn('  census: CENSUS_API_KEY unset — using ACS Summary File (same B25064/B25077 estimates)')
    byZip = null
  }

  if (!byZip) {
    source = 'acs-summary-file'
    const [rentMap, valueMap] = await Promise.all([
      parseSummaryZctaEstimates(SUMMARY_RENT, 'B25064_E001', fetchUa, cacheDir),
      parseSummaryZctaEstimates(SUMMARY_VALUE, 'B25077_E001', fetchUa, cacheDir),
    ])
    byZip = new Map()
    for (const zip of new Set([...rentMap.keys(), ...valueMap.keys()])) {
      byZip.set(zip, {
        medianRent: rentMap.get(zip) ?? null,
        medianHomeValue: valueMap.get(zip) ?? null,
      })
    }
  } else {
    for (const [zip, rec] of byZip) {
      if (rec.medianRent == null && rec.medianHomeValue == null) byZip.delete(zip)
    }
  }

  const obj = Object.fromEntries(byZip)
  await writeFile(
    cachePath,
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      source,
      apiUrl: CENSUS_ACS_API_URL,
      rows: obj,
    }),
  )
  return byZip
}

export function assertCensusSamples(byZip) {
  for (const zip of ['10001', '10301']) {
    const row = byZip.get(zip)
    if (!row) throw new Error(`Census missing sample ZIP ${zip}`)
    const {medianRent, medianHomeValue} = row
    if (medianRent == null || medianRent < 1000 || medianRent > 6000) {
      throw new Error(`Census ${zip} median rent out of range: ${medianRent}`)
    }
    if (medianHomeValue == null || medianHomeValue < 250_000 || medianHomeValue > 3_000_000) {
      throw new Error(`Census ${zip} median home value out of range: ${medianHomeValue}`)
    }
  }
}