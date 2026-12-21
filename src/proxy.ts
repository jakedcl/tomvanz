import {NextResponse} from 'next/server'
import type {NextRequest} from 'next/server'

const MONEY_API_HOSTS = new Set(['moneyapi.dcldev.com', 'www.moneyapi.dcldev.com'])

function moneyApiHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false
  const host = hostHeader.split(':')[0]?.toLowerCase() ?? ''
  return MONEY_API_HOSTS.has(host)
}

/** Never rewrite these on the Money API host — assets, datasets, and platform routes only. */
function passthroughPath(pathname: string): boolean {
  if (pathname.startsWith('/_next')) return true
  if (pathname.startsWith('/maplibre')) return true
  if (pathname.startsWith('/vendor')) return true
  if (pathname.startsWith('/data')) return true
  if (pathname.startsWith('/john-pay')) return true
  if (pathname.startsWith('/api')) return true
  if (pathname === '/robots.txt' || pathname === '/sitemap.xml') return true
  if (pathname.startsWith('/favicon')) return true
  if (pathname.startsWith('/icon')) return true
  if (pathname.startsWith('/apple-touch-icon')) return true
  return false
}

function redirectToMoneyApiHome(request: NextRequest, search = '') {
  const url = request.nextUrl.clone()
  url.pathname = '/'
  url.search = search
  return NextResponse.redirect(url, 308)
}

export function proxy(request: NextRequest) {
  const host = request.headers.get('host')
  if (!moneyApiHost(host)) {
    return NextResponse.next()
  }

  const {pathname, search} = request.nextUrl
  if (passthroughPath(pathname)) {
    return NextResponse.next()
  }

  if (pathname === '/' || pathname === '/pay') {
    const url = request.nextUrl.clone()
    url.pathname = '/john/moneyapi'
    return NextResponse.rewrite(url)
  }

  if (
    pathname === '/john/moneyapi' ||
    pathname === '/john/pay' ||
    pathname.startsWith('/john/moneyapi/') ||
    pathname.startsWith('/john/pay/')
  ) {
    return redirectToMoneyApiHome(request, search)
  }

  return redirectToMoneyApiHome(request)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
}