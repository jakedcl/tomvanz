import type {Metadata} from 'next'
import type {ReactNode} from 'react'
import {Analytics} from '@vercel/analytics/next'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL('https://www.tomvanz.com'),
  title: 'Tom Vanz',
  description: 'Tom Vanz: a map of trips, routes, and places, plus a video compressor for making drone videos smaller before you send them.',
  // Chrome sometimes guesses French from the place names on the map; the page is English.
  other: {google: 'notranslate'},
}

export default function RootLayout({children}: {children: ReactNode}) {
  return (
    <html lang="en" translate="no">
      <body className="min-h-dvh antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
