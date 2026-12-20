import {
  BLS_DATATYPE,
  buildOewsSeriesId,
  metroById,
  WAGE_LADDER_DATATYPES,
} from '@/lib/john-pay/bls-series'
import {getBlsSnapshot, ladderFromSnapshot, socSixDigits} from '@/lib/john-pay/bls-snapshot'
import type {BlsWageLadder} from '@/lib/john-pay/types'

export type BlsApiResult = {
  ladder: BlsWageLadder
  source: 'bls-api' | 'bls-snapshot'
  releaseYear: string | null
}

type BlsResponse = {
  status: string
  message?: string[]
  Results?: {series: {seriesID: string; data?: {year: string; value: string}[]}[]}
}

let dailyV1Failures = 0

function parseLadderFromSeries(
  series: {seriesID: string; data?: {year: string; value: string}[]}[],
): {ladder: BlsWageLadder; year: string | null} {
  const ladder: BlsWageLadder = {
    p10: null,
    p25: null,
    median: null,
    p75: null,
    p90: null,
    employment: null,
  }
  let year: string | null = null
  for (const row of series) {
    const point = row.data?.[0]
    if (point?.year) year = point.year
    const val = point?.value != null ? Number(point.value) : null
    if (val == null || !Number.isFinite(val)) continue
    const id = row.seriesID
    const tail = id.slice(-2)
    if (tail === BLS_DATATYPE.employment) ladder.employment = Math.round(val)
    if (tail === BLS_DATATYPE.annualP10) ladder.p10 = val
    if (tail === BLS_DATATYPE.annualP25) ladder.p25 = val
    if (tail === BLS_DATATYPE.annualMedian) ladder.median = val
    if (tail === BLS_DATATYPE.annualP75) ladder.p75 = val
    if (tail === BLS_DATATYPE.annualP90) ladder.p90 = val
  }
  return {ladder, year}
}

function ladderComplete(ladder: BlsWageLadder | null): boolean {
  return ladder?.median != null && Number.isFinite(ladder.median)
}

export async function fetchOewsLadder(soc: string, areaId: string): Promise<BlsApiResult> {
  const snap = getBlsSnapshot()
  const fallbackRelease = snap.release.year
  const fallback = ladderFromSnapshot(soc, areaId)
  if (ladderComplete(fallback)) {
    return {ladder: fallback!, source: 'bls-snapshot', releaseYear: fallbackRelease}
  }

  const metro = metroById(areaId) ?? metroById('national')!
  const six = socSixDigits(soc)
  const seriesids = [
    buildOewsSeriesId({
      areaType: metro.areaType,
      areaCode: metro.areaCode,
      soc: six,
      datatype: BLS_DATATYPE.employment,
    }),
    ...WAGE_LADDER_DATATYPES.map(({datatype}) =>
      buildOewsSeriesId({
        areaType: metro.areaType,
        areaCode: metro.areaCode,
        soc: six,
        datatype,
      }),
    ),
  ]

  const key = process.env.BLS_API_KEY?.trim()
  const version = key && dailyV1Failures < 3 ? 'v2' : 'v1'
  const endYear = new Date().getFullYear().toString()
  const startYear = (new Date().getFullYear() - 1).toString()

  if (dailyV1Failures >= 25) {
    if (fallback) return {ladder: fallback, source: 'bls-snapshot', releaseYear: fallbackRelease}
    return {
      ladder: {p10: null, p25: null, median: null, p75: null, p90: null, employment: null},
      source: 'bls-snapshot',
      releaseYear: fallbackRelease,
    }
  }

  try {
    const body: Record<string, unknown> = {
      seriesid: seriesids,
      startyear: startYear,
      endyear: endYear,
    }
    if (key && version === 'v2') body.registrationkey = key

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12_000)
    const res = await fetch(`https://api.bls.gov/publicAPI/${version}/timeseries/data/`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
      signal: controller.signal,
      next: {revalidate: 86400},
    })
    clearTimeout(timer)

    if (!res.ok) throw new Error(`BLS HTTP ${res.status}`)
    const data = (await res.json()) as BlsResponse
    const messages = data.message ?? []
    const rateLimited = messages.some(
      (m) => /limit|exceed|threshold/i.test(m) || /REQUEST_NOT_PROCESSED/i.test(data.status),
    )
    if (rateLimited) {
      dailyV1Failures++
      if (fallback) return {ladder: fallback, source: 'bls-snapshot', releaseYear: fallbackRelease}
    }

    const series = data.Results?.series ?? []
    const hasValues = series.some((s) => s.data?.length)
    if (!hasValues || data.status !== 'REQUEST_SUCCEEDED') {
      if (fallback) return {ladder: fallback, source: 'bls-snapshot', releaseYear: fallbackRelease}
      throw new Error(messages.join('; ') || 'BLS returned no data')
    }

    const {ladder, year} = parseLadderFromSeries(series)
    const expectedArea = metro.areaCode.replace(/\D/g, '').padStart(7, '0').slice(-7)
    const seriesAreaOk = series.every((s) => (s.seriesID ?? '').includes(expectedArea))
    if ((!seriesAreaOk || !ladderComplete(ladder)) && fallback) {
      return {ladder: fallback, source: 'bls-snapshot', releaseYear: fallbackRelease}
    }
    return {ladder, source: 'bls-api', releaseYear: year ?? fallbackRelease}
  } catch {
    if (fallback) return {ladder: fallback, source: 'bls-snapshot', releaseYear: fallbackRelease}
    return {
      ladder: {p10: null, p25: null, median: null, p75: null, p90: null, employment: null},
      source: 'bls-snapshot',
      releaseYear: fallbackRelease,
    }
  }
}
