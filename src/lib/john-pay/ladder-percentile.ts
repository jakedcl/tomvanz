import type {BlsWageLadder} from '@/lib/john-pay/types'

export type SalaryPlacement = {
  percentile: number | null
  label: string
}

export function placementOnLadder(salary: number, ladder: BlsWageLadder): SalaryPlacement {
  const points = [
    {p: 10, v: ladder.p10},
    {p: 25, v: ladder.p25},
    {p: 50, v: ladder.median},
    {p: 75, v: ladder.p75},
    {p: 90, v: ladder.p90},
  ].filter((x): x is {p: number; v: number} => x.v != null && Number.isFinite(x.v))

  if (!points.length || !Number.isFinite(salary) || salary <= 0) {
    return {percentile: null, label: 'Not enough BLS wage data to place this salary.'}
  }

  if (salary <= points[0].v) {
    const pct = Math.max(1, Math.round((salary / points[0].v) * points[0].p))
    return {
      percentile: pct,
      label:
        salary < points[0].v
          ? `Below the 10th percentile (roughly bottom ${pct}% of earners in this area).`
          : 'Near the 10th percentile.',
    }
  }

  const last = points[points.length - 1]
  if (salary >= last.v) {
    return {
      percentile: salary > last.v ? 95 : 90,
      label:
        salary > last.v
          ? 'Above the 90th percentile — top tier for this occupation in this area.'
          : 'Near the 90th percentile.',
    }
  }

  for (let i = 1; i < points.length; i++) {
    const lo = points[i - 1]
    const hi = points[i]
    if (salary >= lo.v && salary <= hi.v) {
      const t = (salary - lo.v) / (hi.v - lo.v)
      const pct = Math.round(lo.p + t * (hi.p - lo.p))
      return {
        percentile: pct,
        label: `~${pct}th percentile — higher than about ${pct}% of workers in this occupation in this area.`,
      }
    }
  }

  return {percentile: null, label: 'Could not place salary on the BLS ladder.'}
}