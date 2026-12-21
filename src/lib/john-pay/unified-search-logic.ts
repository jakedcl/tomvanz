import type {UnifiedSearchKind, UnifiedSearchRecord} from '@/lib/john-pay/types'

export const DATASET_TAB_OPTIONS: {id: DatasetFilter; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'company', label: 'Companies'},
  {id: 'job', label: 'Jobs'},
  {id: 'nyc', label: 'NYC Payroll'},
  {id: 'federal', label: 'Federal'},
  {id: 'nonprofit', label: 'Nonprofits'},
]

export type DatasetFilter =
  | 'all'
  | 'company'
  | 'job'
  | 'nyc'
  | 'federal'
  | 'nonprofit'

export type SortMode =
  | 'pay'
  | 'volume'
  | 'overtime'
  | 'ceoRatio'
  | 'revPerEmp'

const KIND_FOR_FILTER: Record<DatasetFilter, UnifiedSearchKind[] | null> = {
  all: null,
  company: ['company', 'sec-company'],
  job: ['job'],
  nyc: ['nyc', 'nyc-agency'],
  federal: ['federal', 'federal-agency'],
  nonprofit: ['nonprofit'],
}

export function filterRecords(
  records: UnifiedSearchRecord[],
  dataset: DatasetFilter,
  query: string,
): UnifiedSearchRecord[] {
  const q = query.trim().toLowerCase()
  let list = records
  const kinds = KIND_FOR_FILTER[dataset]
  if (kinds) list = list.filter((r) => kinds.includes(r.kind))
  if (!q) return list
  return list.filter((r) => {
    const hay = r.searchText ?? `${r.title} ${r.subtitle ?? ''} ${r.badge ?? ''}`.toLowerCase()
    return hay.includes(q)
  })
}

export function sortRecords(records: UnifiedSearchRecord[], mode: SortMode): UnifiedSearchRecord[] {
  const out = [...records]
  out.sort((a, b) => {
    const pick = (r: UnifiedSearchRecord) => {
      if (mode === 'volume') return r.sortKeys.volume ?? 0
      if (mode === 'overtime') return r.sortKeys.overtime ?? 0
      if (mode === 'ceoRatio') return r.sortKeys.ceoRatio ?? 0
      if (mode === 'revPerEmp') return r.sortKeys.revPerEmp ?? r.sortKeys.pay ?? 0
      return r.sortKeys.pay ?? 0
    }
    return pick(b) - pick(a) || a.sortKeys.title.localeCompare(b.sortKeys.title)
  })
  return out
}

type HomeBucket = 'nyc' | 'federal' | 'nonprofit' | 'job' | 'company' | 'sec-company'

/** Balanced home feed when no query: round-robin across source kinds. */
function homeBucketKind(kind: UnifiedSearchKind): HomeBucket | null {
  if (kind === 'nyc-agency') return 'nyc'
  if (kind === 'federal-agency') return 'federal'
  if (kind === 'nyc' || kind === 'federal' || kind === 'job' || kind === 'nonprofit') return kind
  if (kind === 'company' || kind === 'sec-company') return kind === 'sec-company' ? 'sec-company' : 'company'
  return null
}

export function balancedHomeMix(records: UnifiedSearchRecord[], perKind = 7): UnifiedSearchRecord[] {
  const buckets: Record<string, UnifiedSearchRecord[]> = {
    nyc: [],
    job: [],
    federal: [],
    nonprofit: [],
    company: [],
    'sec-company': [],
  }
  for (const r of records) {
    const b = homeBucketKind(r.kind)
    if (!b) continue
    if (buckets[b].length < perKind * 3) buckets[b].push(r)
  }
  for (const k of Object.keys(buckets)) {
    buckets[k].sort((a, b) => (b.sortKeys.pay ?? 0) - (a.sortKeys.pay ?? 0))
  }
  const order: HomeBucket[] = [
    'nyc',
    'federal',
    'nonprofit',
    'job',
    'company',
    'sec-company',
  ]
  const out: UnifiedSearchRecord[] = []
  const seen = new Set<string>()
  for (let round = 0; round < perKind; round++) {
    for (const k of order) {
      const row = buckets[k][round]
      if (row && !seen.has(row.id)) {
        seen.add(row.id)
        out.push(row)
      }
    }
  }
  return out
}

export function badgeForKind(kind: UnifiedSearchKind): string {
  switch (kind) {
    case 'company':
      return 'H-1B / SEC'
    case 'job':
      return 'BLS'
    case 'nyc':
    case 'nyc-agency':
      return 'NYC Payroll'
    case 'federal':
    case 'federal-agency':
      return 'Federal'
    case 'nonprofit':
      return 'Nonprofit'
    case 'sec-company':
      return 'SEC'
    default:
      return 'Pay'
  }
}