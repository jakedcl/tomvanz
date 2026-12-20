import type {BlsOewsSnapshot, BlsWageLadder} from '@/lib/john-pay/types'
import snapshot from '@/data/john-pay/bls-oews-snapshot.json'

export function getBlsSnapshot(): BlsOewsSnapshot {
  return snapshot as BlsOewsSnapshot
}

export function socSixDigits(soc: string): string {
  const digits = soc.replace(/\D/g, '')
  if (digits.length >= 6) return digits.slice(0, 6)
  return digits.padStart(6, '0')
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