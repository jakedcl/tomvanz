import type {IrsZipIncomeRow} from '@/lib/john-pay/types'

let fullById: Map<string, IrsZipIncomeRow> | null = null
let loadPromise: Promise<Map<string, IrsZipIncomeRow>> | null = null

/** Loads the full IRS ZIP payload (with bracket breakdown) once, on demand. */
export function loadIrsZipFull(publicPath: string): Promise<Map<string, IrsZipIncomeRow>> {
  if (fullById) return Promise.resolve(fullById)
  if (!loadPromise) {
    loadPromise = fetch(publicPath)
      .then((res) => {
        if (!res.ok) throw new Error(`IRS ZIP load failed (${res.status})`)
        return res.json() as Promise<{rows: IrsZipIncomeRow[]}>
      })
      .then((data) => {
        fullById = new Map(data.rows.map((r) => [r.id, r]))
        return fullById
      })
      .catch((err) => {
        loadPromise = null
        throw err
      })
  }
  return loadPromise
}