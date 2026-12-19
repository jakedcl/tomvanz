export type JohnPayMeta = {
  dol: {
    fiscalYear: number
    quarter: number
    sourceUrl: string
    /** Human label, e.g. FY2026 Q3 */
    label: string
  }
  filters: {
    caseStatus: string
    fullTimeOnly: boolean
    annualSalaryRange: [number, number]
    description: string
  }
  generatedAt: string
  employerCount: number
}

export type EmployerRole = {
  title: string
  soc: string
  socTitle?: string
  filings: number
  median: number
  min: number
  max: number
  sampleCities: string[]
}

export type EmployerRecord = {
  id: string
  name: string
  filings: number
  median: number
  p25: number
  p75: number
  topCities: string[]
  roles: EmployerRole[]
}

export type SearchCompany = {id: string; name: string; filings: number}
export type SearchJob = {key: string; title: string; soc: string; filings: number}

export type JohnPayIndex = {
  meta: JohnPayMeta
  search: {
    companies: SearchCompany[]
    jobs: SearchJob[]
  }
  starterChips: {
    companies: {id: string; label: string}[]
    jobs: {key: string; label: string}[]
  }
  employers: EmployerRecord[]
}

export type BlsWageLadder = {
  p10: number | null
  p25: number | null
  median: number | null
  p75: number | null
  p90: number | null
  employment: number | null
}

export type BlsOewsSnapshot = {
  release: {
    year: string
    period: string
    source: string
    fetchedAt: string
  }
  occupations: Record<
    string,
    {
      soc: string
      title: string
    }
  >
  areas: Record<
    string,
    {
      id: string
      label: string
      areaType: 'N' | 'M' | 'S'
      areaCode: string
    }
  >
  wages: Record<string, BlsWageLadder>
}