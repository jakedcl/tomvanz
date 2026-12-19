export function formatUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n)
}

export function formatVsMarket(companyMedian: number, blsMedian: number | null): string | null {
  if (blsMedian == null || blsMedian <= 0) return null
  const pct = Math.round(((companyMedian - blsMedian) / blsMedian) * 100)
  if (pct === 0) return 'In line with BLS median'
  if (pct > 0) return `+${pct}% above BLS median`
  return `${pct}% vs BLS median`
}

export function formatUsdShort(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`
  if (n >= 10_000) return `$${Math.round(n / 1000)}k`
  return formatUsd(n)
}