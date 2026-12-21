export function formatUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n)
}

/** Hourly base rates in pay schedule ladders (2 decimal places). */
export function formatUsdHourly(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)
}

export function formatVsMarket(companyMedian: number, blsMedian: number | null): string | null {
  if (blsMedian == null || blsMedian <= 0) return null
  const pct = Math.round(((companyMedian - blsMedian) / blsMedian) * 100)
  if (pct === 0) return 'Near U.S. avg'
  const sign = pct > 0 ? '+' : ''
  return `${sign}${pct}% vs U.S. avg`
}

export function formatSalaryCount(n: number): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? 'salary' : 'salaries'}`
}

export function formatCeoVsWorkerLine(
  ratio: number,
  ceoPay: number,
  workerPay: number,
): string {
  const mult = ratio.toLocaleString('en-US')
  return `CEO makes ${mult}× typical worker (${formatUsdShort(ceoPay)} vs ${formatUsdShort(workerPay)}) (SEC proxy filing)`
}

export function formatUsdShort(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`
  if (n >= 10_000) return `$${Math.round(n / 1000)}k`
  return formatUsd(n)
}

/** Headline figures: `$3.1B` for billions, `$32.1M` for millions. */
export function formatUsdCompact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`
  if (abs >= 10_000) return `$${Math.round(n / 1000)}k`
  return formatUsd(n)
}