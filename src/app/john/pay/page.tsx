import {JohnPayExplorer} from '@/components/john-pay/JohnPayExplorer'
import type {JohnPayIndex} from '@/lib/john-pay/types'
import type {Metadata} from 'next'
import payIndex from '@/data/john-pay/index.json'
import blsSnapshot from '@/data/john-pay/bls-oews-snapshot.json'

export const metadata: Metadata = {
  title: 'Pay explorer · John',
  description: 'Explore H-1B disclosed base salaries and official BLS market wages by company, job, and city.',
  robots: {index: false, follow: false},
}

export default function JohnPayPage() {
  const index = payIndex as unknown as JohnPayIndex
  return (
    <main className="john-pay-page">
      <JohnPayExplorer index={index} blsMeta={blsSnapshot.release} />
    </main>
  )
}