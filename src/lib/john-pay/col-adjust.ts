import type {BeaRppSnapshot} from '@/lib/john-pay/types'

export function adjustNominalPay(nominal: number, rpp: number | null | undefined): number | null {
  if (nominal == null || !Number.isFinite(nominal) || nominal <= 0) return null
  if (rpp == null || !Number.isFinite(rpp) || rpp <= 0) return null
  return Math.round(nominal / (rpp / 100))
}

export function rppForMetro(bea: BeaRppSnapshot | null, metroId: string | null | undefined): number | null {
  if (!bea || !metroId) return null
  return bea.metrosById[metroId] ?? null
}

export function rppForNyc(bea: BeaRppSnapshot | null): number | null {
  return bea?.metrosById?.nyc ?? null
}

export function formatColHint(rpp: number): string {
  return `COL-adj · metro RPP ${rpp.toFixed(1)} (U.S. avg = 100)`
}