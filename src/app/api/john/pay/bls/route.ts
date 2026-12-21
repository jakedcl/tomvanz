import {fetchOewsLadder} from '@/lib/john-pay/bls-fetch'
import {metroById} from '@/lib/john-pay/bls-series'
import {NextResponse} from 'next/server'

export const revalidate = 86400

export async function GET(req: Request) {
  const url = new URL(req.url)
  const soc = url.searchParams.get('soc')?.trim()
  const area = url.searchParams.get('area')?.trim() || 'national'

  if (!soc) {
    return NextResponse.json({error: 'Missing soc query parameter'}, {status: 400})
  }
  if (!metroById(area) && area !== 'national') {
    return NextResponse.json({error: 'Unknown area id'}, {status: 400})
  }

  const result = await fetchOewsLadder(soc, area)
  return NextResponse.json({
    soc,
    area,
    ...result,
  })
}