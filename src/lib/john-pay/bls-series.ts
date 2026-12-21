/** BLS OEWS Public Data API series helpers (OE + U + area type + codes). */

export const BLS_DATATYPE = {
  employment: '01',
  annualP10: '11',
  annualP25: '12',
  annualMedian: '13',
  annualP75: '14',
  annualP90: '15',
} as const

export type BlsDatatypeCode = (typeof BLS_DATATYPE)[keyof typeof BLS_DATATYPE]

export type BlsAreaType = 'N' | 'M' | 'S'

/** Six-digit SOC occupation code in the 25-char OEWS series id (no dash or decimal). */
/** Six-digit OEWS occupation code (drops SOC decimal suffix e.g. `.00`). */
export function socToBlsOccupationCode(soc: string): string {
  const digits = soc.replace(/\D/g, '')
  if (digits.length >= 6) return digits.slice(0, 6)
  return digits.padStart(6, '0')
}

/** 25-character OEWS series id. Industry is always all-industries (`000000`). */
export function buildOewsSeriesId(opts: {
  areaType: BlsAreaType
  areaCode: string
  soc: string
  datatype: BlsDatatypeCode
}): string {
  const area = opts.areaCode.replace(/\D/g, '').padStart(7, '0').slice(-7)
  const occ = socToBlsOccupationCode(opts.soc)
  const dt = opts.datatype.padStart(2, '0')
  return `OEU${opts.areaType}${area}000000${occ}${dt}`
}

export const BLS_NATIONAL_AREA = '0000000'

/** OEWS metro area codes (7-digit CBSA, leading zeros). Names match BLS MSA titles. */
export const JOHN_PAY_METROS = [
  {id: 'national', label: 'United States', areaType: 'N' as const, areaCode: BLS_NATIONAL_AREA},
  {id: 'nyc', label: 'New York metro', areaType: 'M' as const, areaCode: '0035620'}, // New York-Newark-Jersey City
  {id: 'sf', label: 'San Francisco metro', areaType: 'M' as const, areaCode: '0041860'}, // San Francisco-Oakland-Fremont
  {id: 'la', label: 'Los Angeles metro', areaType: 'M' as const, areaCode: '0031080'}, // Los Angeles-Long Beach-Anaheim
  {id: 'sea', label: 'Seattle metro', areaType: 'M' as const, areaCode: '0042660'}, // Seattle-Tacoma-Bellevue
  {id: 'austin', label: 'Austin metro', areaType: 'M' as const, areaCode: '0012420'}, // Austin-Round Rock-San Marcos
  {id: 'chi', label: 'Chicago metro', areaType: 'M' as const, areaCode: '0016980'},
  {id: 'bos', label: 'Boston metro', areaType: 'M' as const, areaCode: '0014360'},
  {id: 'den', label: 'Denver metro', areaType: 'M' as const, areaCode: '0019740'},
  {id: 'atl', label: 'Atlanta metro', areaType: 'M' as const, areaCode: '0012060'},
  {id: 'dal', label: 'Dallas metro', areaType: 'M' as const, areaCode: '0019100'},
] as const

export type JohnPayMetroId = (typeof JOHN_PAY_METROS)[number]['id']

export function metroById(id: string) {
  return JOHN_PAY_METROS.find((m) => m.id === id)
}

export const WAGE_LADDER_DATATYPES = [
  {key: 'p10' as const, datatype: BLS_DATATYPE.annualP10},
  {key: 'p25' as const, datatype: BLS_DATATYPE.annualP25},
  {key: 'median' as const, datatype: BLS_DATATYPE.annualMedian},
  {key: 'p75' as const, datatype: BLS_DATATYPE.annualP75},
  {key: 'p90' as const, datatype: BLS_DATATYPE.annualP90},
]