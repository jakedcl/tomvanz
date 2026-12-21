import type {
  CollegeScorecardRow,
  FecCandidateFinanceRow,
  FederalBahGradeRow,
  FederalBahMhaTable,
  FederalCongressRow,
  FederalJudgeRow,
  FederalMilitaryBasePayRow,
  FederalPayRow,
  FederalUspsRow,
  HealthcareOewsRow,
  HealthcareOpenPaymentsBundle,
  IrsZipIncomeIndex,
  JohnPayIndex,
  NonprofitPayRow,
  NycCampaignFinanceRow,
  NycPayrollRow,
  NyStateSalaryScheduleRow,
  PrevailingWageRow,
  RegionalPayrollRow,
  SchoolEducatorPayRow,
  SecCompanyMetrics,
  SecExecPayRow,
  SportsContractsBundle,
  GovernmentContractsBundle,
  MoneyApiCompareStarter,
  UnionScaleRow,
  PaySchedulesBundle,
  UnifiedSearchIndex,
} from '@/lib/john-pay/types'

export type JohnPayPublicBundle = {
  unified: UnifiedSearchIndex
  nyc: {fiscalYear: number; sourceUrl: string; rows: NycPayrollRow[]}
  mta: {balanceYear: number; sourceUrl: string; rows: RegionalPayrollRow[]}
  panynj: {calendarYear: number; sourceUrl: string; rows: RegionalPayrollRow[]}
  nj: {
    stateYear: string
    authorityYear: string
    sources: {state: string; authorities: string}
    rows: RegionalPayrollRow[]
  }
  nyAuthorities: {fiscalYearEnd: string; sourceUrl: string; rows: RegionalPayrollRow[]}
  prevailing: {sourceUrl: string; rows: PrevailingWageRow[]}
  nyState: {fiscalYears: string; rows: NyStateSalaryScheduleRow[]}
  federal: {sourceLabel: string; rows: FederalPayRow[]}
  nonprofit: {sourceApi: string; rows: NonprofitPayRow[]}
  secMetrics: {companies: SecCompanyMetrics[]}
  secExec: {sourceUrl: string; rows: SecExecPayRow[]}
  unionScales: {rows: UnionScaleRow[]}
  paySchedules: PaySchedulesBundle
  njPrevailing: {sourceUrl: string; rows: PrevailingWageRow[]}
  sports: SportsContractsBundle
  federalBatch2: {
    congress: FederalCongressRow[]
    houseStaff: FederalCongressRow[]
    judges: FederalJudgeRow[]
    usps: FederalUspsRow[]
    bah: {mhaTables: FederalBahMhaTable[]; gradeRows: FederalBahGradeRow[]}
    militaryBasePay?: {rows: FederalMilitaryBasePayRow[]; sourceUrl: string; sourceLabel: string}
  }
  irsZip: IrsZipIncomeIndex
  healthcareOpen: HealthcareOpenPaymentsBundle
  healthcareOews: {rows: HealthcareOewsRow[]}
  schoolsEducator: {rows: SchoolEducatorPayRow[]}
  schoolsScorecard: {rows: CollegeScorecardRow[]}
  politicsNyc: {rows: NycCampaignFinanceRow[]}
  politicsFec: {rows: FecCandidateFinanceRow[]}
  governmentContracts: GovernmentContractsBundle
}

/** Serializable slice shipped in a lazy-loaded tab chunk. */
export type JohnPayTabChunk = {
  records: UnifiedSearchIndex['records']
  bundle?: Partial<JohnPayPublicBundle>
  index?: JohnPayIndex
}

export type JohnPayMapChunk = {
  citiesMap: import('@/lib/john-pay/types').PayCitiesMap
  mapLayers: import('@/lib/john-pay/types').JohnPayMapLayers
  indexSearch: JohnPayIndex['search']
}

export type JohnPayManifest = {
  generatedAt: string
  basePath: string
  countsByTab: Record<string, number>
  compareStarters?: MoneyApiCompareStarter[]
  home: {pool: UnifiedSearchIndex['records']; records: UnifiedSearchIndex['records']}
  tabs: Record<string, string>
  allRecords: string
  index: string
  map: string
  zipMeta: string
  zipSlim: string
  sportsSlim: string
  sources: UnifiedSearchIndex['sources']
}

export const JOHN_PAY_DATA_BASE = '/data/john-pay'