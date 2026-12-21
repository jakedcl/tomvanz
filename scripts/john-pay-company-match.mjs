/** Normalize company names so H-1B employers and SEC labels can be deduped. */

const CORP_SUFFIX =
  /\b(the|an|a|incorporated|corporation|corp|inc|llc|llp|lp|co|company|companies|holdings|group|plc|ltd|limited|n\.?a\.?)\b/gi

/**
 * @param {string} name
 */
export function normalizeCompanyMatchKey(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\bn\.?\s*a\.?\b/gi, ' ')
    .replace(/[.,'"()/\\-]+/g, ' ')
    .replace(CORP_SUFFIX, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * @param {Array<{id: string, name: string}>} employers
 */
export function buildH1bEmployerMatchIndex(employers) {
  /** @type {Map<string, string>} */
  const byNormalized = new Map()
  for (const e of employers) {
    const key = normalizeCompanyMatchKey(e.name)
    if (key && !byNormalized.has(key)) byNormalized.set(key, e.id)
  }
  return byNormalized
}

/**
 * @param {string} label
 * @param {Map<string, string>} byNormalized
 * @param {Set<string>} h1bEmployerIds
 */
export function resolveH1bEmployerIdForSecLabel(label, byNormalized, h1bEmployerIds) {
  const key = normalizeCompanyMatchKey(label)
  const id = byNormalized.get(key)
  if (id && h1bEmployerIds.has(id)) return id
  return null
}