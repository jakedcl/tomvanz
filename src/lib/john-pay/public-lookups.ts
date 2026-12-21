import type {
  FederalBahGradeRow,
  FederalBahMhaTable,
  FederalCongressRow,
  FederalJudgeRow,
  FederalPayRow,
  FederalUspsRow,
  IrsZipIncomeRow,
  NonprofitPayRow,
  NycPayrollRow,
  NyStateSalaryScheduleRow,
  PrevailingWageRow,
  RegionalPayrollRow,
  SecCompanyMetrics,
  SecExecPayRow,
  SportsContractRow,
  UnionScaleRow,
  CmsOpenPaymentRow,
  HealthcareOewsRow,
  SchoolEducatorPayRow,
  CollegeScorecardRow,
  NycCampaignFinanceRow,
  FecCandidateFinanceRow,
  FederalMilitaryBasePayRow,
  FederalContractAwardRow,
  FederalContractRecipientRow,
  NycCityContractRow,
} from '@/lib/john-pay/types'

export type PublicLookups = {
  nycRows: Map<string, NycPayrollRow>
  nycByAgency: Map<string, NycPayrollRow[]>
  nycMeta: {fiscalYear: number; sourceUrl: string}
  federalByKey: Map<string, FederalPayRow>
  federalByAgency: Map<string, FederalPayRow[]>
  federalSource: string
  nonprofitByEin: Map<string, NonprofitPayRow>
  nonprofitApi: string
  secByEmployerId: Map<string, SecCompanyMetrics>
  mtaRows: Map<string, RegionalPayrollRow>
  mtaByAgency: Map<string, RegionalPayrollRow[]>
  mtaMeta: {balanceYear: number; sourceUrl: string}
  panynjRows: Map<string, RegionalPayrollRow>
  panynjByAgency: Map<string, RegionalPayrollRow[]>
  panynjMeta: {calendarYear: number; sourceUrl: string}
  njRows: Map<string, RegionalPayrollRow>
  njByAgency: Map<string, RegionalPayrollRow[]>
  njMeta: {
    stateYear: string
    authorityYear: string
    sources: {state: string; authorities: string}
  }
  prevailingById: Map<string, PrevailingWageRow>
  prevailingSource: string
  nyStateById: Map<string, NyStateSalaryScheduleRow>
  nyStateMeta: {fiscalYears: string}
  congressById: Map<string, FederalCongressRow>
  judgesById: Map<string, FederalJudgeRow>
  uspsById: Map<string, FederalUspsRow>
  bahMhaById: Map<string, FederalBahMhaTable>
  bahGradeById: Map<string, FederalBahGradeRow>
  militaryBaseById: Map<string, FederalMilitaryBasePayRow>
  militaryBaseMidByGrade: Record<string, number>
  bahMhaTables: FederalBahMhaTable[]
  nyAuthRows: Map<string, RegionalPayrollRow>
  nyAuthByAgency: Map<string, RegionalPayrollRow[]>
  nyAuthMeta: {fiscalYearEnd: string; sourceUrl: string}
  zipById: Map<string, IrsZipIncomeRow>
  irsZipSource: string
  irsZipPublicPath: string
  secExecById: Map<string, SecExecPayRow>
  unionScaleById: Map<string, UnionScaleRow>
  payScheduleById: Map<string, import('@/lib/john-pay/types').PaySchedule>
  njPrevailingById: Map<string, PrevailingWageRow>
  njPrevailingSource: string
  sportsById: Map<string, SportsContractRow>
  cmsOpenById: Map<string, CmsOpenPaymentRow>
  healthcareOewsById: Map<string, HealthcareOewsRow>
  schoolEducatorById: Map<string, SchoolEducatorPayRow>
  collegeScorecardById: Map<string, CollegeScorecardRow>
  nycCampaignById: Map<string, NycCampaignFinanceRow>
  fecById: Map<string, FecCandidateFinanceRow>
  federalContractAwardById: Map<string, FederalContractAwardRow>
  federalContractRecipientById: Map<string, FederalContractRecipientRow>
  nycCityContractById: Map<string, NycCityContractRow>
}