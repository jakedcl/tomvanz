import {JohnPayExplorer} from '@/components/john-pay/JohnPayExplorer'
import type {JohnPayIndex} from '@/lib/john-pay/types'
import type {Metadata} from 'next'
import payIndex from '@/data/john-pay/index.json'
import citiesMap from '@/data/john-pay/cities-map.json'
import type {PayCitiesMap} from '@/lib/john-pay/types'

export const metadata: Metadata = {
  title: 'Public Salary Search · John',
  description:
    'Search real U.S. government pay records: company H-1B filings (DOL), job and city averages (BLS), and CEO pay ratios (SEC).',
  robots: {index: false, follow: false},
}

export default function JohnPayPage() {
  const index = payIndex as unknown as JohnPayIndex
  return (
    <main className="john-pay-page">
      <JohnPayExplorer index={index} citiesMap={citiesMap as PayCitiesMap} />
    </main>
  )
}