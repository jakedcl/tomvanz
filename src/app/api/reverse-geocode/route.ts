import {NextResponse} from 'next/server'

import {reverseGeocodePlace} from '@/lib/reverse-geocode'
import {consumeStudioRateLimit, requireStudioUser} from '@/lib/studio-auth'

export const maxDuration = 30

export async function POST(request: Request) {
  const auth = await requireStudioUser(request.headers.get('authorization'))
  if (!auth.ok) {
    if (auth.status === 403) {
      return NextResponse.json(
        {error: 'Your account does not have permission to look up places in this project.'},
        {status: 403},
      )
    }
    return NextResponse.json({error: 'Sign in to Studio to look up places.'}, {status: 401})
  }
  if (!consumeStudioRateLimit(auth.userId)) {
    return NextResponse.json({error: 'Too many requests. Try again in a few minutes.'}, {status: 429})
  }

  let body: {lat?: number; lng?: number}
  try {
    body = (await request.json()) as {lat?: number; lng?: number}
  } catch {
    return NextResponse.json({error: 'Expected JSON body with lat and lng.'}, {status: 400})
  }

  const {lat, lng} = body
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat!) > 90 || Math.abs(lng!) > 180) {
    return NextResponse.json({error: 'Invalid coordinates.'}, {status: 400})
  }

  const place = await reverseGeocodePlace(lat!, lng!)
  return NextResponse.json({place})
}