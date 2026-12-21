import {humanizeLabel} from '@/components/john-pay/display'

export type MapJobOption = {key: string; label: string; filings: number}

/** Dropdown options with disambiguation when the same title maps to multiple occupation codes. */
export function mapJobSelectOptions(jobs: {key: string; title: string; filings: number}[]): MapJobOption[] {
  const sorted = [...jobs].sort((a, b) => b.filings - a.filings)
  const titleCounts = new Map<string, number>()
  for (const j of sorted) {
    const norm = j.title.trim().toLowerCase()
    titleCounts.set(norm, (titleCounts.get(norm) ?? 0) + 1)
  }
  const seenLabel = new Set<string>()
  const out: MapJobOption[] = []
  for (const j of sorted) {
    const norm = j.title.trim().toLowerCase()
    const dup = (titleCounts.get(norm) ?? 0) > 1
    const base = humanizeLabel(j.title)
    let label = base
    if (dup) {
      label = `${base} · ${j.filings.toLocaleString('en-US')} salaries`
    }
    const dedupe = label.toLowerCase()
    if (seenLabel.has(dedupe)) continue
    seenLabel.add(dedupe)
    out.push({key: j.key, label, filings: j.filings})
    if (out.length >= 80) break
  }
  return out
}