'use client'

import {PrevailingWageDetail} from './PrevailingWageDetail'
import type {PrevailingWageRow} from '@/lib/john-pay/types'

export function NjPrevailingWageDetail({
  row,
  sourceUrl,
}: {
  row: PrevailingWageRow
  sourceUrl: string
}) {
  return <PrevailingWageDetail row={row} sourceUrl={row.sourceUrl ?? sourceUrl} />
}
