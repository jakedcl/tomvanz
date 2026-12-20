import {JohnPayExplorer} from '@/components/john-pay/JohnPayExplorer'
import type {JohnPayIndex} from '@/lib/john-pay/types'
import type {Metadata} from 'next'
import payIndex from '@/data/john-pay/index.json'
import citiesMap from '@/data/john-pay/cities-map.json'
import type {PayCitiesMap} from '@/lib/john-pay/types'

export const metadata: Metadata = {
  title: 'Pay explorer · John',
  description: 'Look up what companies and jobs pay across the U.S.',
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