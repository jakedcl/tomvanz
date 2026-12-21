import {JohnPayExplorer} from '@/components/john-pay/JohnPayExplorer'
import type {Metadata} from 'next'

export const metadata: Metadata = {
  title: {absolute: 'Money API · Public Pay Explorer'},
  description:
    'Official public pay data: H-1B, BLS wages, NYC & NY/NJ payroll, IRS ZIP income, Census ACS housing, DFAS military base pay & BAH, NY authorities, nonprofits, SEC, and more.',
  robots: {index: false, follow: false},
  alternates: {canonical: 'https://moneyapi.dcldev.com/'},
  metadataBase: new URL('https://moneyapi.dcldev.com'),
  openGraph: {
    title: 'Money API · Public Pay Explorer',
    url: 'https://moneyapi.dcldev.com/',
    siteName: 'Money API',
  },
  twitter: {
    card: 'summary',
    title: 'Money API · Public Pay Explorer',
    description:
      'Official public pay data: H-1B, BLS wages, NYC & NY/NJ payroll, IRS ZIP income, Census ACS housing, DFAS military base pay & BAH, NY authorities, nonprofits, SEC, and more.',
  },
}

export default function JohnMoneyApiPage() {
  return (
    <main className="john-pay-page">
      <JohnPayExplorer />
    </main>
  )
}