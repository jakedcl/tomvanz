/**
 * Deterministic deduplication helpers for Money API ingest + unified search index.
 */

/** @param {string} name */
export function normalizeEntityName(name) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,]+$/g, '')
}

/**
 * USASpending often returns several recipient_ids per legal name (legacy entities).
 * Keep the row with the largest obligation per name + performance state.
 *
 * @template {{ recipientName: string, performanceState: string, obligatedAmount: number }} T
 * @param {T[]} rows
 * @returns {{ rows: T[], removed: number }}
 */
export function dedupeFederalRecipientsByName(rows) {
  const best = new Map()
  for (const row of rows) {
    const key = `${normalizeEntityName(row.recipientName)}|${String(row.performanceState ?? '').toUpperCase()}`
    const prev = best.get(key)
    if (!prev || (row.obligatedAmount ?? 0) > (prev.obligatedAmount ?? 0)) {
      best.set(key, row)
    }
  }
  const out = [...best.values()]
  return {rows: out, removed: rows.length - out.length}
}

/**
 * @typedef {import('../src/lib/john-pay/types').UnifiedSearchRecord} UnifiedSearchRecord
 */

const DEDUPE_KINDS = new Set([
  'federal-contract-recipient',
  'fec-candidate',
  'nyc-campaign',
])

/**
 * @param {string} kind
 * @param {UnifiedSearchRecord} r
 */
function dedupeKeyForRecord(kind, r) {
  if (kind === 'federal-contract-recipient') {
    const state =
      r.subtitle?.match(/·\s*([A-Z]{2})\s+performance/i)?.[1] ??
      r.metroId === 'nyc'
        ? 'NY'
        : r.searchText?.includes(' nj ')
          ? 'NJ'
          : ''
    return `fed-rcpt:${normalizeEntityName(r.title)}|${state}`
  }
  if (kind === 'fec-candidate' || kind === 'nyc-campaign') {
    return `${kind}:${normalizeEntityName(r.title)}|${String(r.subtitle ?? '').toLowerCase()}`
  }
  return `${kind}:${r.detailKey ?? r.id}`
}

/**
 * Collapse near-duplicate unified search rows (same visible entity within a kind).
 *
 * @param {UnifiedSearchRecord[]} records
 * @returns {{ records: UnifiedSearchRecord[], removed: number, removedByKind: Record<string, number> }}
 */
export function dedupeUnifiedSearchRecords(records) {
  const removedByKind = /** @type {Record<string, number>} */ ({})
  /** @type {Map<string, UnifiedSearchRecord>} */
  const winners = new Map()

  for (const r of records) {
    if (!DEDUPE_KINDS.has(r.kind)) continue
    const key = dedupeKeyForRecord(r.kind, r)
    const prev = winners.get(key)
    if (!prev) {
      winners.set(key, r)
      continue
    }
    removedByKind[r.kind] = (removedByKind[r.kind] || 0) + 1
    const prevPay = prev.sortKeys?.pay ?? prev.pay ?? 0
    const pay = r.sortKeys?.pay ?? r.pay ?? 0
    if (pay > prevPay) winners.set(key, r)
  }

  const ordered = []
  const seen = new Set()
  for (const r of records) {
    if (DEDUPE_KINDS.has(r.kind)) {
      const win = winners.get(dedupeKeyForRecord(r.kind, r))
      if (!win || win.id !== r.id || seen.has(r.id)) continue
      seen.add(r.id)
      ordered.push(r)
      continue
    }
    if (seen.has(r.id)) continue
    seen.add(r.id)
    ordered.push(r)
  }

  const removed = records.length - ordered.length
  return {records: ordered, removed, removedByKind}
}