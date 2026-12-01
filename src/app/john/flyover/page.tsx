import type {Metadata} from 'next'
import {JohnFlyover} from '@/components/john/JohnFlyover'

export const metadata: Metadata = {
  title: 'Lil Road Trip flyover',
  robots: {index: false, follow: false},
}

export default function Page() {
  return <JohnFlyover />
}
