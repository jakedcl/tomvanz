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

export type PayCityEmployer = {id: string; name: string; filings: number; median: number}
export type PayCityRole = {title: string; soc: string; filings: number; median: number}

/** Compact filter tuples: [employerId or roleKey, filings, median] */
export type PayCityRecord = {
  id: string
  city: string
  state: string
  label: string
  lat: number
  lng: number
  filings: number
  median: number
  p25: number
  p75: number
  metroId?: string
  topEmployers: PayCityEmployer[]
  topRoles: PayCityRole[]
  employerIndex: [string, number, number][]
  roleIndex: [string, number, number][]
}

export type PayCitiesMap = {
  meta: {
    generatedAt: string
    geocodeSource: string
    uniqueWorksiteCities: number
    geocodedCities: number
    mappedCities: number
    filingRowsInMap: number
  }
  cities: PayCityRecord[]
}

export type BeaRppSnapshot = {
  generatedAt: string
  year: number
  sources: {metro: string; state: string}
  metrosByCbsa: Record<string, number>
  metrosById: Record<string, number>
  statesByAbbr: Record<string, number>
}

export type UnifiedSearchKind =
  | 'company'
  | 'job'
  | 'nyc'
  | 'nyc-agency'
  | 'mta'
  | 'mta-agency'
  | 'panynj'
  | 'panynj-agency'
  | 'nj'
  | 'nj-agency'
  | 'prevailing-wage'
  | 'nj-prevailing-wage'
  | 'union-scale'
  | 'ny-state-schedule'
  | 'federal'
  | 'federal-agency'
  | 'federal-congress'
  | 'federal-judge'
  | 'federal-usps'
  | 'federal-bah'
  | 'federal-military-base-pay'
  | 'federal-gs-schedule'
  | 'ny-authorities'
  | 'ny-authorities-agency'
  | 'zip-income'
  | 'nonprofit'
  | 'sec-company'
  | 'sec-exec'
  | 'sports-contract'
  | 'cms-open-payment'
  | 'healthcare-bls'
  | 'school-educator'
  | 'college-scorecard'
  | 'nyc-campaign'
  | 'fec-candidate'
  | 'federal-contract-award'
  | 'federal-contract-recipient'
  | 'nyc-city-contract'

export type UnifiedSearchRecord = {
  id: string
  kind: UnifiedSearchKind
  title: string
  subtitle: string | null
  badge: string | null
  pay: number | null
  records: number | null
  secondaryStat: number | null
  secondaryLabel?: string | null
  sortKeys: {
    pay: number
    volume: number
    overtime?: number
    ceoRatio?: number
    revPerEmp?: number
    title: string
  }
  detailKey: string
  metroId?: string | null
  searchText?: string
  /** Extra dataset tabs (e.g. union schedules also in Schools) — one row in All/search/compare */
  extraTabs?: string[]
  /** Semantic tags for UI (e.g. union membership pill) */
  tags?: string[]
}

export type UnifiedSearchIndex = {
  generatedAt: string
  sources: Record<string, unknown>
  countsByKind: Record<string, number>
  records: UnifiedSearchRecord[]
}

export type NycPayrollRow = {
  agency: string
  title: string
  headcount: number
  avgBaseSalary: number
  avgOvertime?: number
  avgTotalPay?: number
}

/** Shared shape for MTA, Port Authority, and NJ payroll snapshots */
export type RegionalPayrollRow = NycPayrollRow & {agencyKey?: string}

export type PrevailingWageRow = {
  id: string
  trade: string
  hourlyBase: number
  hourlySupplement: number
  hourlyTotal: number
  annualFte2080: number
  effectiveLabel: string
  scheduleLabel: string
  scheduleTag?: string
  sourceUrl?: string
}

export type SecExecPayRow = {
  id: string
  cik: number
  companyName: string
  role: string
  fiscalYearEnd: string | null
  fiscalYearLabel: string
  totalComp: number
  edgarUrl: string
  accession?: string | null
  source: string
  supplementReason?: string
}

export type UnionScaleRow = {
  id: string
  union: string
  title: string
  stepLabel?: string
  hourlyBase?: number | null
  hourlyBenefits?: number | null
  hourlyTotal?: number | null
  annualPay?: number | null
  totalPackageAnnual?: number | null
  notes?: string
  sourceUrl: string
  sourceLabel: string
}

export type PayScheduleStep = {
  label: string
  annual?: number | null
  hourly?: number | null
  monthly?: number | null
  highlight?: 'start' | 'top'
}

export type PayScheduleTrack = {
  id: string
  label: string
  steps: PayScheduleStep[]
  /** Military YOS column labels when steps align to columns */
  yosLabels?: string[]
}

export type PayScheduleVariant = {
  id: string
  label: string
  tracks: PayScheduleTrack[]
}

export type PaySchedulePromotion = {
  label: string
  annual: number
  highlight?: 'top'
}

export type PaySchedule = {
  id: string
  listKind: Extract<
    UnifiedSearchKind,
    | 'union-scale'
    | 'ny-state-schedule'
    | 'federal-usps'
    | 'federal-military-base-pay'
    | 'federal-gs-schedule'
    | 'school-educator'
  >
  title: string
  subtitle: string
  badge: string
  summaryLine: string
  payMin: number
  payMax: number
  sourceUrl: string
  sourceLabel: string
  notes?: string
  tracks: PayScheduleTrack[]
  /** Multiple progression tables (UPS tracks, GS locality, NALC tables) */
  variants?: PayScheduleVariant[]
  promotions?: PaySchedulePromotion[]
  searchText?: string
  metroId?: string | null
  /** Lazy-loaded detail JSON path under /data/john-pay/ when tracks are omitted from tab chunks */
  detailChunk?: string
}

export type PaySchedulesBundle = {
  generatedAt: string
  sources: Record<string, string>
  schedules: PaySchedule[]
}

export type SportsContractRow = {
  id: string
  league: 'NFL' | 'NBA' | 'MLS'
  playerName: string
  team: string
  position?: string
  annualSalary: number
  totalValue?: number | null
  guaranteed?: number | null
  yearSigned?: number | null
  contractYears?: number | null
  sourceUrl: string
  sourceLabel: string
  detailUrl?: string
}

export type SportsContractsBundle = {
  generatedAt: string
  sources: Record<string, string>
  stats?: {nfl?: number; nba?: number; total?: number}
  slimPublicPath: string
  rows: SportsContractRow[]
}

export type NyStateSalaryScheduleRow = {
  id: string
  title: string
  bargainingUnit: string
  effectiveDate: string
  step1Pay: number | null
  jobRatePay: number | null
  locationBand: string
  sourceUrl: string
  scheduleLabel: string
}

export type FederalPayRow = {
  key: string
  agysub: string
  occ: string
  agency: string
  occupation: string
  headcount: number
  avgSalary: number
}

export type NonprofitPayRow = {
  ein: number
  name: string
  city?: string
  state?: string
  category?: string
  filingYear?: number
  totrevenue?: number
  totfuncexpns?: number
  compnsatncurrofcr?: number
  officerCompLabel: string
  pdfUrl?: string
  searchKeywords?: string[]
}

export type SecCompanyMetrics = {
  employerId: string
  cik: string
  label: string
  filingYear?: number | null
  revenue?: number | null
  netIncome?: number | null
  employees?: number | null
  revPerEmp?: number | null
  profitPerEmp?: number | null
  source: string
}

export type IrsZipIncomeBracket = {
  stub: number
  label: string
  returns: number
  totalAgi: number
  avgAgi: number
}

export type IrsZipIncomeRow = {
  id: string
  zip: string
  state: string
  areaLabel: string
  lat: number
  lng: number
  totalReturns: number
  avgAgi: number
  avgWages: number
  medianRent?: number | null
  medianHomeValue?: number | null
  rentToIncome?: number | null
  share200kPlus: number | null
  share100kPlus: number
  brackets?: IrsZipIncomeBracket[]
}

export type IrsZipIncomeIndex = {
  generatedAt: string
  taxYear: number
  sourceUrl: string
  /** Full rows including AGI bracket breakdown (on-demand fetch). */
  publicPath: string
  /** Slim rows without brackets (lazy-loaded for By ZIP search). */
  slimPublicPath: string
  stats: {zips: number; mapSample: number}
}

export type FederalCongressRow = {
  id: string
  role: string
  subtitle?: string
  payAnnual?: number
  payQuarterly?: number
  payAnnualizedQtr?: number
  headcount?: number
  disbursementCount?: number
  sourceUrl: string
  sourceLabel: string
}

export type FederalJudgeRow = {
  id: string
  role: string
  subtitle?: string
  payAnnual: number
  sourceUrl: string
  sourceLabel: string
}

export type FederalUspsRow = {
  id: string
  role: string
  subtitle: string
  payStart: number
  payMid: number
  payTop: number
  hourlyNotes?: string
  sourceUrl: string
  sourceLabel: string
}

export type FederalBahMhaTable = {
  id: string
  mha: string
  label: string
  state: string
  year: number
  note: string
  withDependents: Record<string, number>
  withoutDependents: Record<string, number>
  sourceUrl: string
  sourceLabel: string
}

export type FederalBahGradeRow = {
  id: string
  mha: string
  grade: string
  label: string
  state: string
  payMonthlyWith: number
  payMonthlyWithout: number | null
  payAnnualWith: number
  payAnnualWithout: number | null
  sourceUrl: string
  sourceLabel: string
}

export type FederalMilitaryBasePayRow = {
  id: string
  grade: string
  role: string
  subtitle: string
  payStartMonthly: number
  payMidMonthly: number
  payTopMonthly: number
  payStartAnnual: number
  payMidAnnual: number
  payTopAnnual: number
  sourceUrl: string
  sourceLabel: string
}

export type JohnPayMapLayers = {
  generatedAt: string
  geocodeSource: string
  irsZip?: {
    taxYear: number
    sourceUrl: string
    points: {
      zip: string
      lat: number
      lng: number
      avgAgi: number
      medianRent?: number | null
      medianHomeValue?: number | null
      returns: number
      state: string
    }[]
  }
  metros: {id: string; label: string; lat: number; lng: number}[]
  bls: {
    occupations: {key: string; soc: string; title: string}[]
    pointsByOccupationKey: Record<
      string,
      {
        metroId: string
        label: string
        lat: number
        lng: number
        employment: number | null
        p25: number | null
        median: number
        p75: number | null
      }[]
    >
  }
  nonprofitCities: {
    id: string
    label: string
    lat: number
    lng: number
    nonprofits: {
      ein: number
      name: string
      filingYear?: number | null
      totrevenue?: number | null
      compnsatncurrofcr?: number | null
      officerCompLabel: string
    }[]
  }[]
  nyc: {lat: number; lng: number; label: string}
}

export type CmsOpenPaymentRow = {
  id: string
  recipientType: string
  name: string
  specialty?: string | null
  state?: string | null
  city?: string | null
  programYear: number
  totalPayments: number
  paymentCount: number
  manufacturerSample?: string | null
  sourceUrl: string
  sourceLabel: string
}

export type HealthcareOpenPaymentsBundle = {
  generatedAt: string
  programYear: number
  sourceUrl: string
  physicians: CmsOpenPaymentRow[]
  hospitals: CmsOpenPaymentRow[]
}

export type HealthcareOewsRow = {
  id: string
  soc: string
  title: string
  programYear: string
  usMedian: number | null
  usEmployment: number | null
  nycMedian: number | null
  nycEmployment: number | null
  sourceUrl: string
  sourceLabel: string
}

export type SchoolEducatorPayRow = {
  id: string
  employer: string
  title: string
  headcount: number
  avgBaseSalary: number
  avgOvertime?: number | null
  avgTotalPay: number
  programYear: string
  region: string
  sourceUrl: string
  sourceLabel: string
}

export type CollegeScorecardRow = {
  id: string
  unitId: string
  name: string
  city: string
  state: string
  control: string
  enrollment: number | null
  medianEarnings10yr: number | null
  tuitionSticker: number | null
  netPrice: number | null
  medianDebt: number | null
  sourceUrl: string
  sourceLabel: string
}

export type NycCampaignFinanceRow = {
  id: string
  candidateName: string
  electionCycle: string
  office: string
  contributionsNet: number
  matchingFunds: number
  publicFundsReceived: number
  spendingNet: number
  sourceUrl: string
  sourceLabel: string
}

export type FederalContractAwardRow = {
  id: string
  awardId: string
  recipientName: string
  awardingAgency: string
  obligatedAmount: number
  fiscalYear: string
  performanceState: string
  generatedInternalId?: string
  sourceUrl: string
  sourceLabel: string
  apiSource: string
}

export type FederalContractRecipientRow = {
  id: string
  recipientName: string
  recipientId: string
  awardingAgency: string | null
  obligatedAmount: number
  fiscalYear: string
  performanceState: string
  sourceUrl: string
  sourceLabel: string
  apiSource: string
}

export type NycCityContractRow = {
  id: string
  contractId: string
  vendor: string
  agency: string
  purpose: string
  contractValue: number
  fiscalYear: string
  sourceUrl: string
  detailUrl?: string
  sourceLabel: string
  apiSource: string
}

export type GovernmentContractsBundle = {
  generatedAt: string
  fiscalYear: {label: string; start: string; end: string}
  sources: Record<string, string>
  federalAwards: FederalContractAwardRow[]
  federalRecipients: FederalContractRecipientRow[]
  nycContracts: NycCityContractRow[]
}

export type MoneyApiCompareStarter = {
  id: string
  label: string
  recordIds: string[]
}

export type FecCandidateFinanceRow = {
  id: string
  candidateId: string
  name: string
  party: string
  office: string
  state: string | null
  cycleYear: string
  receiptsTotal: number
  disbursementsTotal: number
  cashOnHandClose: number
  coverageThrough: string | null
  sourceUrl: string
  sourceLabel: string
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