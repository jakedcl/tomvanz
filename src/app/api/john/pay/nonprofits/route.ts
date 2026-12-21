import {mapPropublicaSearchHits} from '@/lib/john-pay/propublica-map'
import {NextResponse} from 'next/server'

export const revalidate = 3600

const PROPUBLICA_API = 'https://projects.propublica.org/nonprofits/api/v2'
const FETCH_UA = 'tomvanz-john-pay/1.0 (https://tomvanz.com/john/pay)'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const q = url.searchParams.get('q')?.trim() ?? ''
  if (q.length < 2) {
    return NextResponse.json({error: 'Query must be at least 2 characters'}, {status: 400})
  }

  try {
    const apiUrl = `${PROPUBLICA_API}/search.json?q=${encodeURIComponent(q)}&page=0`
    const res = await fetch(apiUrl, {
      headers: {'User-Agent': FETCH_UA},
      next: {revalidate: 3600},
    })
    if (res.status === 404) {
      return NextResponse.json({query: q, results: [], source: PROPUBLICA_API})
    }
    if (!res.ok) {
      return NextResponse.json(
        {error: 'Nonprofit search temporarily unavailable', query: q, results: []},
        {status: 502},
      )
    }
    const data = (await res.json()) as {organizations?: unknown[]}
    const results = mapPropublicaSearchHits(q, data)
    return NextResponse.json({
      query: q,
      results,
      source: PROPUBLICA_API,
    })
  } catch {
    return NextResponse.json(
      {error: 'Nonprofit search failed', query: q, results: []},
      {status: 502},
    )
  }
}