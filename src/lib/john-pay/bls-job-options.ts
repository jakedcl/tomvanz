import {JOHN_PAY_METROS} from '@/lib/john-pay/bls-series'
import {getBlsSnapshot, ladderFromSnapshot} from '@/lib/john-pay/bls-snapshot'

export type BlsJobOption = {key: string; title: string}

/** All BLS OEWS occupations in the snapshot (148), sorted by title. */
export function listAllBlsJobOptions(): BlsJobOption[] {
  const snap = getBlsSnapshot()
  return Object.values(snap.occupations)
    .map((o) => ({key: `${o.soc}::${o.title}`, title: o.title}))
    .sort((a, b) => a.title.localeCompare(b.title, 'en'))
}

export function defaultMetroIdForSoc(soc: string): string {
  if (ladderFromSnapshot(soc, 'nyc')?.median != null) return 'nyc'
  if (ladderFromSnapshot(soc, 'national')?.median != null) return 'national'
  for (const m of JOHN_PAY_METROS) {
    if (m.id === 'national') continue
    if (ladderFromSnapshot(soc, m.id)?.median != null) return m.id
  }
  return 'national'
}