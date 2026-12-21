import {mkdir} from 'node:fs/promises'
import {createWriteStream, existsSync, statSync} from 'node:fs'
import {pipeline} from 'node:stream/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.join(__dirname, '..')
export const OUT_DIR = path.join(ROOT, 'src/data/john-pay')
export const CACHE_DIR = path.join(ROOT, '.cache/john-pay')

export const FETCH_UA = 'tomvanz-john-pay-ingest/1.0 (contact@tomvanz.com)'
export const SEC_USER_AGENT = 'tomvanz john-pay/1.0 (contact@tomvanz.com)'

/** OEWS metro area codes (7-digit CBSA). Same ids as `build-john-pay-data.mjs` / `bls-series.ts`. */
export const METROS = [
  {id: 'national', label: 'United States', areaType: 'N', areaCode: '0000000', cbsa: null},
  {id: 'nyc', label: 'New York metro', areaType: 'M', areaCode: '0035620', cbsa: '35620'},
  {id: 'sf', label: 'San Francisco metro', areaType: 'M', areaCode: '0041860', cbsa: '41860'},
  {id: 'la', label: 'Los Angeles metro', areaType: 'M', areaCode: '0031080', cbsa: '31080'},
  {id: 'sea', label: 'Seattle metro', areaType: 'M', areaCode: '0042660', cbsa: '42660'},
  {id: 'austin', label: 'Austin metro', areaType: 'M', areaCode: '0012420', cbsa: '12420'},
  {id: 'chi', label: 'Chicago metro', areaType: 'M', areaCode: '0016980', cbsa: '16980'},
  {id: 'bos', label: 'Boston metro', areaType: 'M', areaCode: '0014360', cbsa: '14460'},
  {id: 'den', label: 'Denver metro', areaType: 'M', areaCode: '0019740', cbsa: '19740'},
  {id: 'atl', label: 'Atlanta metro', areaType: 'M', areaCode: '0012060', cbsa: '12060'},
  {id: 'dal', label: 'Dallas metro', areaType: 'M', areaCode: '0019100', cbsa: '19100'},
]

export const STATE_FIPS_TO_ABBR = {
  '01000': 'AL',
  '02000': 'AK',
  '04000': 'AZ',
  '05000': 'AR',
  '06000': 'CA',
  '08000': 'CO',
  '09000': 'CT',
  '10000': 'DE',
  '11000': 'DC',
  '12000': 'FL',
  '13000': 'GA',
  '15000': 'HI',
  '16000': 'ID',
  '17000': 'IL',
  '18000': 'IN',
  '19000': 'IA',
  '20000': 'KS',
  '21000': 'KY',
  '22000': 'LA',
  '23000': 'ME',
  '24000': 'MD',
  '25000': 'MA',
  '26000': 'MI',
  '27000': 'MN',
  '28000': 'MS',
  '29000': 'MO',
  '30000': 'MT',
  '31000': 'NE',
  '32000': 'NV',
  '33000': 'NH',
  '34000': 'NJ',
  '35000': 'NM',
  '36000': 'NY',
  '37000': 'NC',
  '38000': 'ND',
  '39000': 'OH',
  '40000': 'OK',
  '41000': 'OR',
  '42000': 'PA',
  '44000': 'RI',
  '45000': 'SC',
  '46000': 'SD',
  '47000': 'TN',
  '48000': 'TX',
  '49000': 'UT',
  '50000': 'VT',
  '51000': 'VA',
  '53000': 'WA',
  '54000': 'WV',
  '55000': 'WI',
  '56000': 'WY',
}

export function slugify(name) {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** Stable detail key for regional payroll rows (disambiguates PANYNJ departments, etc.). */
export function payrollDetailKey(row) {
  const scope = String(row.agencyKey ?? row.agency ?? '').trim()
  const title = String(row.title ?? '').trim()
  return `${scope}::${title}`
}

export function payrollRecordId(prefix, row) {
  return `${prefix}:${slugify(payrollDetailKey(row))}`
}

export function socToOcc(soc) {
  const digits = String(soc).replace(/\D/g, '')
  if (digits.length >= 6) return digits.slice(0, 6)
  return digits.padStart(6, '0')
}

export async function ensureDirs() {
  await mkdir(OUT_DIR, {recursive: true})
  await mkdir(CACHE_DIR, {recursive: true})
}

export async function fetchText(url, userAgent = FETCH_UA) {
  const res = await fetch(url, {
    headers: {'User-Agent': userAgent},
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res.text()
}

export async function downloadFile(url, dest, userAgent = FETCH_UA) {
  await mkdir(path.dirname(dest), {recursive: true})
  if (existsSync(dest)) return dest
  const res = await fetch(url, {
    headers: {'User-Agent': userAgent},
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  await pipeline(res.body, createWriteStream(dest))
  return dest
}

/** Parse a single BEA regional CSV row (quoted fields). */
export function parseBeaCsvLine(line) {
  const out = []
  let cur = ''
  let inQ = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      inQ = !inQ
      continue
    }
    if (c === ',' && !inQ) {
      out.push(cur.trim())
      cur = ''
      continue
    }
    cur += c
  }
  out.push(cur.trim())
  return out
}

export function pickLatestYearColumn(headers) {
  const years = headers
    .map((h) => Number(h))
    .filter((y) => y >= 2008 && y <= 2100)
    .sort((a, b) => b - a)
  return years[0] ?? null
}

export function fileByteSize(filePath) {
  try {
    return statSync(filePath).size
  } catch {
    return 0
  }
}