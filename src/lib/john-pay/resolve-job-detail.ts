import {getBlsSnapshot, ladderFromSnapshot, socSixDigits} from '@/lib/john-pay/bls-snapshot'

export type JobDetailMeta = {title: string; soc: string; filings: number; source: 'bls' | 'h1b'}

/** Resolve unified search `detailKey` to JobPanel metadata (BLS + H-1B job titles). */
export function resolveJobDetailMeta(
  detailKey: string,
  h1bByKey: Map<string, {title: string; soc: string; filings: number}>,
): JobDetailMeta | null {
  const fromH1b = h1bByKey.get(detailKey)
  if (fromH1b) return {...fromH1b, source: 'h1b'}

  const parts = detailKey.split('::')
  if (parts.length < 2) return null
  const soc = parts[0]!.trim()
  const titleFromKey = parts.slice(1).join('::').trim()
  const six = socSixDigits(soc)
  const snap = getBlsSnapshot()
  const blsTitle = snap.occupations[six]?.title
  const hasBls = Boolean(blsTitle || ladderFromSnapshot(soc, 'national'))
  if (!hasBls && !titleFromKey) return null

  return {
    title: blsTitle || titleFromKey,
    soc,
    filings: 0,
    source: 'bls',
  }
}