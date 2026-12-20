import {humanizeLabel} from '@/components/john-pay/display'

export type MapJobOption = {key: string; label: string; filings: number}

function socShort(soc: string): string {
  const digits = soc.replace(/\D/g, '')
  if (digits.length >= 6) {
    const six = digits.slice(0, 6)
    return `${six.slice(0, 2)}-${six.slice(2)}`
  }
  return soc
}

/** Dropdown options with disambiguation when the same title maps to multiple SOCs. */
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
      const soc = j.key.split('::')[0] ?? ''
      label = `${base} (${socShort(soc)})`
    }
    const dedupe = label.toLowerCase()
    if (seenLabel.has(dedupe)) continue
    seenLabel.add(dedupe)
    out.push({key: j.key, label, filings: j.filings})
    if (out.length >= 80) break
  }
  return out
}