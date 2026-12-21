'use client'

import dynamic from 'next/dynamic'

export const PayMapPanelLazy = dynamic(
  () => import('@/components/john-pay/PayMapPanel').then((m) => m.PayMapPanel),
  {
    ssr: false,
    loading: () => <p className="jp-panel jp-muted">Loading map…</p>,
  },
)