'use client'

import {formatVsMarket} from '@/components/john-pay/format'
import {medianFromSnapshot} from '@/lib/john-pay/bls-snapshot'

type Props = {
  companyMedian: number
  soc: string
  areaId?: string
}

export function VsMarketBadge({companyMedian, soc, areaId = 'national'}: Props) {
  const blsMedian = medianFromSnapshot(soc, areaId)
  const text = formatVsMarket(companyMedian, blsMedian)
  if (!text) return null
  const positive = text.startsWith('+')
  const negative = text.startsWith('-')
  return (
    <span
      className={
        positive
          ? 'jp-badge jp-badge-up'
          : negative
            ? 'jp-badge jp-badge-down'
            : 'jp-badge'
      }
    >
      {text}
    </span>
  )
}