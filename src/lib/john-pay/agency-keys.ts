export const NASA_AGENCY_KEY = 'NASA'

/** Stable federal agency key used in search index `detailKey` and grouping. */
export function federalAgencyStorageKey(agencyField: string): string {
  let s = agencyField.replace(/\r/g, '').trim()
  if (/^[A-Z0-9]{2,5}-/.test(s)) s = s.replace(/^[A-Z0-9]{2,5}-/, '')
  return s.trim().toUpperCase()
}

export function federalAgencyGroupKey(row: {agysub?: string; agency: string}): string {
  if (row.agysub?.startsWith('NN')) return NASA_AGENCY_KEY
  return federalAgencyStorageKey(row.agency)
}

const AGENCY_KINDS = new Set(['nyc-agency', 'federal-agency'])

export function isAgencySearchKind(kind: string): boolean {
  return AGENCY_KINDS.has(kind)
}

/** Boost grouped agency rows when the query matches a dedicated alias token. */
export function rankAgencyAliasFirst(
  records: import('@/lib/john-pay/types').UnifiedSearchRecord[],
  query: string,
): import('@/lib/john-pay/types').UnifiedSearchRecord[] {
  const q = query.trim().toLowerCase()
  if (!q) return records

  const agencies: typeof records = []
  const rest: typeof records = []

  for (const r of records) {
    if (isAgencyAliasMatch(r, q)) agencies.push(r)
    else rest.push(r)
  }

  return agencies.length ? [...agencies, ...rest] : records
}

function isAgencyAliasMatch(
  record: import('@/lib/john-pay/types').UnifiedSearchRecord,
  q: string,
): boolean {
  if (!isAgencySearchKind(record.kind)) return false
  const tokens = (record.searchText ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.includes(q)) return true
  return (record.searchText ?? '').toLowerCase().includes(` ${q} `)
}