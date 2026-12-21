import {mapPropublicaOrgDetail} from '@/lib/john-pay/propublica-map'
import {NextResponse} from 'next/server'

export const revalidate = 86400

const PROPUBLICA_API = 'https://projects.propublica.org/nonprofits/api/v2'
const FETCH_UA = 'tomvanz-john-pay/1.0 (https://tomvanz.com/john/pay)'

type RouteContext = {params: Promise<{ein: string}>}

export async function GET(_req: Request, context: RouteContext) {
  const {ein: rawEin} = await context.params
  const ein = rawEin.replace(/\D/g, '')
  if (!ein) {
    return NextResponse.json({error: 'Invalid EIN'}, {status: 400})
  }

  try {
    const apiUrl = `${PROPUBLICA_API}/organizations/${ein}.json`
    const res = await fetch(apiUrl, {
      headers: {'User-Agent': FETCH_UA},
      next: {revalidate: 86400},
    })
    if (res.status === 404) {
      return NextResponse.json({error: 'Organization not found'}, {status: 404})
    }
    if (!res.ok) {
      return NextResponse.json({error: 'Nonprofit detail temporarily unavailable'}, {status: 502})
    }
    const data = (await res.json()) as Record<string, unknown>
    const detail = mapPropublicaOrgDetail(ein, data)
    if (!detail) {
      return NextResponse.json({error: 'No filing data for this organization'}, {status: 404})
    }
    return NextResponse.json(detail)
  } catch {
    return NextResponse.json({error: 'Nonprofit detail request failed'}, {status: 502})
  }
}