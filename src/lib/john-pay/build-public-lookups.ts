import {federalAgencyGroupKey} from '@/lib/john-pay/agency-keys'
import {payrollDetailKey} from '@/lib/john-pay/payroll-detail-key'
import type {JohnPayPublicBundle} from '@/lib/john-pay/john-pay-bundle'
import type {PublicLookups} from '@/lib/john-pay/public-lookups'
import type {
  FederalPayRow,
  IrsZipIncomeRow,
  NycPayrollRow,
  RegionalPayrollRow,
  SportsContractRow,
} from '@/lib/john-pay/types'

/** Merge partial bundles from lazy-loaded tab chunks (last write wins per slice). */
export function mergePublicBundles(
  parts: Partial<JohnPayPublicBundle>[],
): JohnPayPublicBundle {
  const empty: JohnPayPublicBundle = {
    unified: {generatedAt: '', sources: {}, countsByKind: {}, records: []},
    nyc: {fiscalYear: 0, sourceUrl: '', rows: []},
    mta: {balanceYear: 0, sourceUrl: '', rows: []},
    panynj: {calendarYear: 0, sourceUrl: '', rows: []},
    nj: {stateYear: '', authorityYear: '', sources: {state: '', authorities: ''}, rows: []},
    nyAuthorities: {fiscalYearEnd: '', sourceUrl: '', rows: []},
    prevailing: {sourceUrl: '', rows: []},
    nyState: {fiscalYears: '', rows: []},
    federal: {sourceLabel: '', rows: []},
    nonprofit: {sourceApi: '', rows: []},
    secMetrics: {companies: []},
    secExec: {sourceUrl: '', rows: []},
    unionScales: {rows: []},
    paySchedules: {generatedAt: '', sources: {}, schedules: []},
    njPrevailing: {sourceUrl: '', rows: []},
    sports: {
      generatedAt: '',
      sources: {},
      slimPublicPath: '/john-pay/sports-search-slim.json',
      rows: [],
    },
    federalBatch2: {
      congress: [],
      houseStaff: [],
      judges: [],
      usps: [],
      bah: {mhaTables: [], gradeRows: []},
    },
    irsZip: {
      generatedAt: '',
      taxYear: 0,
      sourceUrl: '',
      publicPath: '',
      slimPublicPath: '/john-pay/irs-zip-slim.json',
      stats: {zips: 0, mapSample: 0},
    },
    healthcareOpen: {
      generatedAt: '',
      programYear: 0,
      sourceUrl: '',
      physicians: [],
      hospitals: [],
    },
    healthcareOews: {rows: []},
    schoolsEducator: {rows: []},
    schoolsScorecard: {rows: []},
    politicsNyc: {rows: []},
    politicsFec: {rows: []},
    governmentContracts: {
      generatedAt: '',
      fiscalYear: {label: '', start: '', end: ''},
      sources: {},
      federalAwards: [],
      federalRecipients: [],
      nycContracts: [],
    },
  }
  return parts.reduce<JohnPayPublicBundle>((acc, part) => {
    const nextFederalBatch2 = part.federalBatch2
      ? {
          ...acc.federalBatch2,
          ...part.federalBatch2,
          bah: part.federalBatch2.bah ?? acc.federalBatch2.bah,
        }
      : acc.federalBatch2
    return {
      ...acc,
      ...part,
      nyc: part.nyc ?? acc.nyc,
      mta: part.mta ?? acc.mta,
      panynj: part.panynj ?? acc.panynj,
      nj: part.nj ?? acc.nj,
      nyAuthorities: part.nyAuthorities ?? acc.nyAuthorities,
      prevailing: part.prevailing ?? acc.prevailing,
      nyState: part.nyState ?? acc.nyState,
      federal: part.federal ?? acc.federal,
      nonprofit: part.nonprofit ?? acc.nonprofit,
      secMetrics: part.secMetrics ?? acc.secMetrics,
      secExec: part.secExec ?? acc.secExec,
      unionScales: part.unionScales ?? acc.unionScales,
      paySchedules: part.paySchedules ?? acc.paySchedules,
      njPrevailing: part.njPrevailing ?? acc.njPrevailing,
      sports: part.sports ?? acc.sports,
      federalBatch2: nextFederalBatch2,
      irsZip: part.irsZip ?? acc.irsZip,
      healthcareOpen: part.healthcareOpen ?? acc.healthcareOpen,
      healthcareOews: part.healthcareOews ?? acc.healthcareOews,
      schoolsEducator: part.schoolsEducator ?? acc.schoolsEducator,
      schoolsScorecard: part.schoolsScorecard ?? acc.schoolsScorecard,
      politicsNyc: part.politicsNyc ?? acc.politicsNyc,
      politicsFec: part.politicsFec ?? acc.politicsFec,
      governmentContracts: part.governmentContracts ?? acc.governmentContracts,
    }
  }, empty)
}

export function buildPublicLookups(
  publicBundle: JohnPayPublicBundle,
  zipSlimRows: IrsZipIncomeRow[] | null,
  sportsSlimRows: SportsContractRow[] | null,
): PublicLookups {
  const nycRows = new Map<string, NycPayrollRow>()
  const nycByAgency = new Map<string, NycPayrollRow[]>()
  for (const row of publicBundle.nyc.rows) {
    nycRows.set(`${row.agency}::${row.title}`, row)
    const list = nycByAgency.get(row.agency) ?? []
    list.push(row)
    nycByAgency.set(row.agency, list)
  }
  const federalByKey = new Map(publicBundle.federal.rows.map((r) => [r.key, r]))
  const federalByAgency = new Map<string, FederalPayRow[]>()
  for (const row of publicBundle.federal.rows) {
    const key = federalAgencyGroupKey(row)
    const list = federalByAgency.get(key) ?? []
    list.push(row)
    federalByAgency.set(key, list)
  }
  const nonprofitByEin = new Map(publicBundle.nonprofit.rows.map((r) => [String(r.ein), r]))
  const secByEmployerId = new Map(publicBundle.secMetrics.companies.map((c) => [c.employerId, c]))

  const payrollMaps = (rows: RegionalPayrollRow[]) => {
    const byKey = new Map<string, RegionalPayrollRow>()
    const byAgency = new Map<string, RegionalPayrollRow[]>()
    for (const row of rows) {
      byKey.set(payrollDetailKey(row), row)
      const list = byAgency.get(row.agency) ?? []
      list.push(row)
      byAgency.set(row.agency, list)
    }
    return {byKey, byAgency}
  }
  const mta = payrollMaps(publicBundle.mta.rows)
  const panynj = payrollMaps(publicBundle.panynj.rows)
  const nj = payrollMaps(publicBundle.nj.rows)
  const nyAuth = payrollMaps(publicBundle.nyAuthorities.rows)
  const prevailingById = new Map(publicBundle.prevailing.rows.map((r) => [r.id, r]))
  const nyStateById = new Map(publicBundle.nyState.rows.map((r) => [r.id, r]))
  const congressById = new Map(
    [...publicBundle.federalBatch2.congress, ...publicBundle.federalBatch2.houseStaff].map((r) => [
      r.id,
      r,
    ]),
  )
  const judgesById = new Map(publicBundle.federalBatch2.judges.map((r) => [r.id, r]))
  const uspsById = new Map(publicBundle.federalBatch2.usps.map((r) => [r.id, r]))
  const bahMhaById = new Map(publicBundle.federalBatch2.bah.mhaTables.map((r) => [r.id, r]))
  const bahGradeById = new Map(publicBundle.federalBatch2.bah.gradeRows.map((r) => [r.id, r]))
  const militaryBaseById = new Map(
    (publicBundle.federalBatch2.militaryBasePay?.rows ?? []).map((r) => [r.id, r]),
  )
  const militaryBaseMidByGrade = Object.fromEntries(
    (publicBundle.federalBatch2.militaryBasePay?.rows ?? []).map((r) => [r.grade, r.payMidAnnual]),
  )
  const zipById = new Map<string, IrsZipIncomeRow>((zipSlimRows ?? []).map((r) => [r.id, r]))
  const secExecById = new Map(publicBundle.secExec.rows.map((r) => [r.id, r]))
  const unionScaleById = new Map(publicBundle.unionScales.rows.map((r) => [r.id, r]))
  const payScheduleById = new Map(
    (publicBundle.paySchedules?.schedules ?? []).map((r) => [r.id, r]),
  )
  const njPrevailingById = new Map(publicBundle.njPrevailing.rows.map((r) => [r.id, r]))
  const sportsById = new Map(
    (sportsSlimRows ?? publicBundle.sports.rows).map((r) => [r.id, r]),
  )
  const cmsOpenById = new Map<string, import('@/lib/john-pay/types').CmsOpenPaymentRow>()
  for (const r of publicBundle.healthcareOpen.physicians) cmsOpenById.set(r.id, r)
  for (const r of publicBundle.healthcareOpen.hospitals) cmsOpenById.set(r.id, r)
  const healthcareOewsById = new Map(publicBundle.healthcareOews.rows.map((r) => [r.id, r]))
  const schoolEducatorById = new Map(publicBundle.schoolsEducator.rows.map((r) => [r.id, r]))
  const collegeScorecardById = new Map(publicBundle.schoolsScorecard.rows.map((r) => [r.id, r]))
  const nycCampaignById = new Map(publicBundle.politicsNyc.rows.map((r) => [r.id, r]))
  const fecById = new Map(publicBundle.politicsFec.rows.map((r) => [r.id, r]))
  const gc = publicBundle.governmentContracts
  const federalContractAwardById = new Map((gc?.federalAwards ?? []).map((r) => [r.id, r]))
  const federalContractRecipientById = new Map((gc?.federalRecipients ?? []).map((r) => [r.id, r]))
  const nycCityContractById = new Map((gc?.nycContracts ?? []).map((r) => [r.id, r]))

  return {
    nycRows,
    nycByAgency,
    nycMeta: {
      fiscalYear: publicBundle.nyc.fiscalYear,
      sourceUrl: publicBundle.nyc.sourceUrl,
    },
    mtaRows: mta.byKey,
    mtaByAgency: mta.byAgency,
    mtaMeta: publicBundle.mta,
    panynjRows: panynj.byKey,
    panynjByAgency: panynj.byAgency,
    panynjMeta: publicBundle.panynj,
    njRows: nj.byKey,
    njByAgency: nj.byAgency,
    njMeta: publicBundle.nj,
    nyAuthRows: nyAuth.byKey,
    nyAuthByAgency: nyAuth.byAgency,
    nyAuthMeta: publicBundle.nyAuthorities,
    prevailingById,
    prevailingSource: publicBundle.prevailing.sourceUrl,
    nyStateById,
    nyStateMeta: publicBundle.nyState,
    federalByKey,
    federalByAgency,
    federalSource: publicBundle.federal.sourceLabel,
    nonprofitByEin,
    nonprofitApi: publicBundle.nonprofit.sourceApi,
    secByEmployerId,
    congressById,
    judgesById,
    uspsById,
    bahMhaById,
    bahGradeById,
    militaryBaseById,
    militaryBaseMidByGrade,
    bahMhaTables: publicBundle.federalBatch2.bah.mhaTables,
    zipById,
    irsZipSource: publicBundle.irsZip.sourceUrl,
    irsZipPublicPath: publicBundle.irsZip.publicPath,
    secExecById,
    unionScaleById,
    payScheduleById,
    njPrevailingById,
    njPrevailingSource: publicBundle.njPrevailing.sourceUrl,
    sportsById,
    cmsOpenById,
    healthcareOewsById,
    schoolEducatorById,
    collegeScorecardById,
    nycCampaignById,
    fecById,
    federalContractAwardById,
    federalContractRecipientById,
    nycCityContractById,
  }
}
