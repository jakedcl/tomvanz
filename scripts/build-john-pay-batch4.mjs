/**
 * Batch 4: NY State public authority payroll (NY Open Data) for metro / LI / Westchester.
 * Run: node scripts/build-john-pay-batch4.mjs
 */

import {writeFile} from 'node:fs/promises'
import path from 'node:path'
import {FETCH_UA, OUT_DIR, ensureDirs, slugify} from './john-pay-ingest-common.mjs'

const NY_AUTH_URL = 'https://data.ny.gov/resource/unag-2p27.json'
const TITLE_ROW_CAP_PER_AUTHORITY = 40

function parseMoney(s) {
  const n = Number(String(s).replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function titleCase(raw) {
  const s = String(raw ?? '').trim().replace(/\s+/g, ' ')
  if (!s) return 'Unknown title'
  if (s !== s.toUpperCase() || s.length < 4) {
    return s
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\bAnd\b/g, 'and')
  }
  return s
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bAnd\b/g, 'and')
}

function normalizeTitle(raw) {
  return titleCase(raw).replace(/\s+/g, ' ').trim()
}

function authorityAllowed(name) {
  const u = String(name).toUpperCase()
  const keys = [
    'LONG ISLAND POWER',
    'LIPA',
    'THRUWAY',
    'NASSAU',
    'SUFFOLK',
    'WESTCHESTER',
    'POWER AUTHORITY',
    'NYPA',
    'METROPOLITAN TRANSPORTATION',
    'PORT AUTHORITY',
    'BRIDGE',
    'TUNNEL',
    'INDUSTRIAL DEVELOPMENT',
    'HOUSING FINANCE',
    'ECONOMIC DEVELOPMENT',
    'PUBLIC BENEFIT',
    'MUNICIPAL',
    'WATER AUTHORITY',
    'ELECTRIC',
    'TRANSIT',
    'AVIATION',
  ]
  if (keys.some((k) => u.includes(k))) return true
  if (u.includes('AUTHORITY') && (u.includes('NEW YORK') || u.includes('NY '))) return true
  return false
}

async function latestFiscalYearEnd() {
  const url = `${NY_AUTH_URL}?$select=fiscal_year_end_date&$order=fiscal_year_end_date%20DESC&$limit=1`
  const res = await fetch(url, {headers: {'User-Agent': FETCH_UA}})
  if (!res.ok) throw new Error(`NY authorities meta HTTP ${res.status}`)
  const [row] = await res.json()
  return String(row?.fiscal_year_end_date ?? '').slice(0, 10)
}

async function fetchAuthoritiesForYear(fyEnd) {
  const limit = 50_000
  let offset = 0
  const all = []
  const where = encodeURIComponent(`fiscal_year_end_date='${fyEnd}T00:00:00.000'`)
  for (;;) {
    const url = `${NY_AUTH_URL}?$limit=${limit}&$offset=${offset}&$where=${where}`
    const res = await fetch(url, {headers: {'User-Agent': FETCH_UA}})
    if (!res.ok) throw new Error(`NY authorities HTTP ${res.status}: ${url}`)
    const batch = await res.json()
    if (!batch.length) break
    all.push(...batch)
    if (batch.length < limit) break
    offset += limit
  }
  return all
}

function capRowsByAgency(rows, cap) {
  const counts = new Map()
  const out = []
  for (const row of rows) {
    const c = counts.get(row.agency) ?? 0
    if (c >= cap) continue
    counts.set(row.agency, c + 1)
    out.push(row)
  }
  return out
}

async function main() {
  await ensureDirs()
  console.log('NY public authority salaries…')
  const fyEnd = await latestFiscalYearEnd()
  const raw = await fetchAuthoritiesForYear(fyEnd)
  console.log('  fiscal year end:', fyEnd, 'rows:', raw.length)

  const filtered = raw.filter((r) => authorityAllowed(r.authority_name ?? ''))
  console.log('  after authority filter:', filtered.length)

  const byKey = new Map()
  for (const r of filtered) {
    const agency = String(r.authority_name ?? '').trim()
    const title = normalizeTitle(r.title)
    const key = `${agency}::${title}`
    const pay =
      parseMoney(r.total_compensation) ||
      parseMoney(r.actual_salary_paid) ||
      parseMoney(r.base_annualized_salary)
    if (pay < 25_000) continue
    const cur = byKey.get(key) ?? {
      agency,
      agencyKey: slugify(agency),
      title,
      employees: 0,
      paySum: 0,
      baseSum: 0,
      otSum: 0,
    }
    cur.employees += 1
    cur.paySum += pay
    cur.baseSum += parseMoney(r.base_annualized_salary)
    cur.otSum += parseMoney(r.overtime_paid)
    byKey.set(key, cur)
  }

  let rows = []
  for (const [, v] of byKey) {
    if (v.employees < 1) continue
    rows.push({
      agency: v.agency,
      agencyKey: v.agencyKey,
      title: v.title,
      headcount: v.employees,
      avgBaseSalary: Math.round(v.baseSum / v.employees),
      avgOvertime: Math.round(v.otSum / v.employees),
      avgTotalPay: Math.round(v.paySum / v.employees),
    })
  }
  rows.sort((a, b) => b.headcount - a.headcount || b.avgTotalPay - a.avgTotalPay)
  rows = capRowsByAgency(rows, TITLE_ROW_CAP_PER_AUTHORITY)

  if (rows.length < 10) throw new Error(`NY authorities: expected published rows, got ${rows.length}`)

  for (const row of rows) {
    if (row.avgTotalPay < 25_000 || row.avgTotalPay > 1_000_000) {
      throw new Error(`NY authority pay out of range: ${row.agency} ${row.title} ${row.avgTotalPay}`)
    }
    if (row.title === row.title.toUpperCase() && row.title.length > 6) {
      throw new Error(`NY authority title still ALL CAPS: ${row.title}`)
    }
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    fiscalYearEnd: fyEnd,
    sourceUrl: NY_AUTH_URL,
    stats: {raw: raw.length, published: rows.length},
    rows,
  }

  await writeFile(path.join(OUT_DIR, 'ny-authorities-payroll.json'), JSON.stringify(payload))
  console.log('  published payroll rows:', rows.length)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})