import type {BlsOewsSnapshot, BlsWageLadder} from '@/lib/john-pay/types'
import snapshot from '@/data/john-pay/bls-oews-snapshot.json'

export function getBlsSnapshot(): BlsOewsSnapshot {
  return snapshot as BlsOewsSnapshot
}

export function socSixDigits(soc: string): string {
  return soc.replace(/\D/g, '').padStart(6, '0').slice(-6)
}

export function wageKey(soc: string, areaId: string): string {
  return `${socSixDigits(soc)}:${areaId}`
}

export function ladderFromSnapshot(soc: string, areaId: string): BlsWageLadder | null {
  const snap = getBlsSnapshot()
  const key = wageKey(soc, areaId)
  return snap.wages[key] ?? null
}

export function medianFromSnapshot(soc: string, areaId = 'national'): number | null {
  return ladderFromSnapshot(soc, areaId)?.median ?? null
}