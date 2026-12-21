import {recordBelongsToTab} from '@/lib/john-pay/multitab'
import type {
  IrsZipIncomeRow,
  SportsContractRow,
  UnifiedSearchKind,
  UnifiedSearchRecord,
} from '@/lib/john-pay/types'

export const DATASET_TAB_OPTIONS: {id: DatasetFilter; label: string}[] = [
  {id: 'all', label: 'All'},
  {id: 'company', label: 'Companies'},
  {id: 'exec', label: 'Execs'},
  {id: 'job', label: 'Jobs'},
  {id: 'union', label: 'Unions'},
  {id: 'nyc', label: 'NY / NJ'},
  {id: 'federal', label: 'Federal'},
  {id: 'healthcare', label: 'Healthcare'},
  {id: 'schools', label: 'Schools'},
  {id: 'politics', label: 'Politics'},
  {id: 'sports', label: 'Sports'},
  {id: 'zip', label: 'By ZIP'},
  {id: 'nonprofit', label: 'Nonprofits'},
  {id: 'contracts', label: 'Contracts'},
  {id: 'compare', label: 'Compare'},
]

export type DatasetFilter =
  | 'all'
  | 'company'
  | 'exec'
  | 'job'
  | 'union'
  | 'nyc'
  | 'federal'
  | 'healthcare'
  | 'schools'
  | 'politics'
  | 'sports'
  | 'zip'
  | 'nonprofit'
  | 'contracts'
  | 'compare'

export type FederalSubFilter = 'all' | 'gs' | 'congress' | 'judges' | 'usps' | 'base-pay' | 'bah'

export const FEDERAL_SUBFILTER_OPTIONS: {id: FederalSubFilter; label: string}[] = [
  {id: 'all', label: 'All Federal'},
  {id: 'gs', label: 'GS / Agencies'},
  {id: 'congress', label: 'Congress'},
  {id: 'judges', label: 'Judges'},
  {id: 'usps', label: 'USPS'},
  {id: 'base-pay', label: 'Military Base Pay'},
  {id: 'bah', label: 'Military BAH'},
]

export type NyNjSubFilter = 'all' | 'nyc' | 'mta' | 'panynj' | 'nj' | 'ny-state' | 'ny-authorities'
export type JobsSubFilter = 'all' | 'bls'
export type UnionsSubFilter = 'all' | 'nyc-prevailing' | 'union-scales' | 'nj-prevailing'
export type SportsSubFilter = 'all' | 'nfl' | 'nba' | 'mls'

export const NY_NJ_SUBFILTER_OPTIONS: {id: NyNjSubFilter; label: string}[] = [
  {id: 'all', label: 'All NY/NJ'},
  {id: 'nyc', label: 'NYC'},
  {id: 'mta', label: 'MTA'},
  {id: 'panynj', label: 'Port Authority'},
  {id: 'nj', label: 'NJ'},
  {id: 'ny-state', label: 'NY State'},
  {id: 'ny-authorities', label: 'NY Authorities'},
]

export const JOBS_SUBFILTER_OPTIONS: {id: JobsSubFilter; label: string}[] = [
  {id: 'all', label: 'All Jobs'},
  {id: 'bls', label: 'BLS Occupations'},
]

export const UNIONS_SUBFILTER_OPTIONS: {id: UnionsSubFilter; label: string}[] = [
  {id: 'all', label: 'All Unions'},
  {id: 'nyc-prevailing', label: 'NYC Prevailing'},
  {id: 'union-scales', label: 'Union Scales'},
  {id: 'nj-prevailing', label: 'NJ Prevailing'},
]

export const SPORTS_SUBFILTER_OPTIONS: {id: SportsSubFilter; label: string}[] = [
  {id: 'all', label: 'All Sports'},
  {id: 'nfl', label: 'NFL'},
  {id: 'nba', label: 'NBA'},
  {id: 'mls', label: 'MLS'},
]

export type HealthcareSubFilter = 'all' | 'open-payments' | 'clinical-pay'
export type SchoolsSubFilter = 'all' | 'educator-pay' | 'college-outcomes'
export type PoliticsSubFilter = 'all' | 'nyc-cfb' | 'fec'

export const HEALTHCARE_SUBFILTER_OPTIONS: {id: HealthcareSubFilter; label: string}[] = [
  {id: 'all', label: 'All Healthcare'},
  {id: 'open-payments', label: 'CMS Open Payments'},
  {id: 'clinical-pay', label: 'Clinical & Hospital Pay'},
]

export const SCHOOLS_SUBFILTER_OPTIONS: {id: SchoolsSubFilter; label: string}[] = [
  {id: 'all', label: 'All Schools'},
  {id: 'educator-pay', label: 'Educator & University Pay'},
  {id: 'college-outcomes', label: 'College Outcomes'},
]

export const POLITICS_SUBFILTER_OPTIONS: {id: PoliticsSubFilter; label: string}[] = [
  {id: 'all', label: 'All Politics'},
  {id: 'nyc-cfb', label: 'NYC Campaign Finance'},
  {id: 'fec', label: 'Federal Elections (FEC)'},
]

export type ContractsSubFilter = 'all' | 'federal-awards' | 'federal-contractors' | 'nyc-city'

export const CONTRACTS_SUBFILTER_OPTIONS: {id: ContractsSubFilter; label: string}[] = [
  {id: 'all', label: 'All Contracts'},
  {id: 'federal-awards', label: 'Federal Awards'},
  {id: 'federal-contractors', label: 'Federal Contractors'},
  {id: 'nyc-city', label: 'NYC City'},
]

export type SortMode =
  | 'pay'
  | 'volume'
  | 'overtime'
  | 'ceoRatio'
  | 'revPerEmp'

const NY_NJ_KINDS: UnifiedSearchKind[] = [
  'nyc',
  'nyc-agency',
  'mta',
  'mta-agency',
  'panynj',
  'panynj-agency',
  'nj',
  'nj-agency',
  'ny-state-schedule',
  'ny-authorities',
  'ny-authorities-agency',
]

const JOBS_KINDS: UnifiedSearchKind[] = ['job']

const UNION_KINDS: UnifiedSearchKind[] = [
  'prevailing-wage',
  'nj-prevailing-wage',
  'union-scale',
]

const EXEC_KINDS: UnifiedSearchKind[] = ['sec-exec']

const SPORTS_KINDS: UnifiedSearchKind[] = ['sports-contract']

const HEALTHCARE_KINDS: UnifiedSearchKind[] = ['cms-open-payment', 'healthcare-bls']

const SCHOOLS_KINDS: UnifiedSearchKind[] = ['school-educator', 'college-scorecard']

const POLITICS_KINDS: UnifiedSearchKind[] = ['nyc-campaign', 'fec-candidate']

const CONTRACTS_KINDS: UnifiedSearchKind[] = [
  'federal-contract-award',
  'federal-contract-recipient',
  'nyc-city-contract',
]

const FEDERAL_KINDS: UnifiedSearchKind[] = [
  'federal',
  'federal-agency',
  'federal-congress',
  'federal-judge',
  'federal-usps',
  'federal-bah',
  'federal-military-base-pay',
  'federal-gs-schedule',
]

const KIND_FOR_FILTER: Record<DatasetFilter, UnifiedSearchKind[] | null> = {
  all: null,
  company: ['company', 'sec-company'],
  exec: EXEC_KINDS,
  job: JOBS_KINDS,
  union: UNION_KINDS,
  nyc: NY_NJ_KINDS,
  federal: FEDERAL_KINDS,
  healthcare: HEALTHCARE_KINDS,
  schools: SCHOOLS_KINDS,
  politics: POLITICS_KINDS,
  sports: SPORTS_KINDS,
  zip: ['zip-income'],
  nonprofit: ['nonprofit'],
  contracts: CONTRACTS_KINDS,
  compare: null,
}

const TAB_FOR_KIND = new Map<UnifiedSearchKind, DatasetFilter>()
for (const [tab, kinds] of Object.entries(KIND_FOR_FILTER) as [DatasetFilter, UnifiedSearchKind[] | null][]) {
  if (!kinds) continue
  for (const kind of kinds) TAB_FOR_KIND.set(kind, tab)
}

/** Lazy-load tab chunk path for a unified record / detail kind. */
export function datasetTabForKind(kind: UnifiedSearchKind): DatasetFilter | null {
  return TAB_FOR_KIND.get(kind) ?? null
}

const FEDERAL_SUBFILTER_KINDS: Record<FederalSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  gs: ['federal', 'federal-agency', 'federal-gs-schedule'],
  congress: ['federal-congress'],
  judges: ['federal-judge'],
  usps: ['federal-usps'],
  'base-pay': ['federal-military-base-pay'],
  bah: ['federal-bah'],
}

const NY_NJ_SUBFILTER_KINDS: Record<NyNjSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  nyc: ['nyc', 'nyc-agency'],
  mta: ['mta', 'mta-agency'],
  panynj: ['panynj', 'panynj-agency'],
  nj: ['nj', 'nj-agency'],
  'ny-state': ['ny-state-schedule'],
  'ny-authorities': ['ny-authorities', 'ny-authorities-agency'],
}

const JOBS_SUBFILTER_KINDS: Record<JobsSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  bls: ['job'],
}

const UNIONS_SUBFILTER_KINDS: Record<UnionsSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  'nyc-prevailing': ['prevailing-wage'],
  'union-scales': ['union-scale'],
  'nj-prevailing': ['nj-prevailing-wage'],
}

const SPORTS_SUBFILTER_LEAGUE: Record<SportsSubFilter, SportsContractRow['league'] | null> = {
  all: null,
  nfl: 'NFL',
  nba: 'NBA',
  mls: 'MLS',
}

const HEALTHCARE_SUBFILTER_KINDS: Record<HealthcareSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  'open-payments': ['cms-open-payment'],
  'clinical-pay': ['healthcare-bls'],
}

const SCHOOLS_SUBFILTER_KINDS: Record<SchoolsSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  'educator-pay': ['school-educator'],
  'college-outcomes': ['college-scorecard'],
}

const POLITICS_SUBFILTER_KINDS: Record<PoliticsSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  'nyc-cfb': ['nyc-campaign'],
  fec: ['fec-candidate'],
}

const CONTRACTS_SUBFILTER_KINDS: Record<ContractsSubFilter, UnifiedSearchKind[] | null> = {
  all: null,
  'federal-awards': ['federal-contract-award'],
  'federal-contractors': ['federal-contract-recipient'],
  'nyc-city': ['nyc-city-contract'],
}

function zipHousingSubtitle(row: IrsZipIncomeRow, taxYear: number): string {
  const base = `IRS SOI TY${taxYear} · ${row.state} · ${row.totalReturns.toLocaleString()} returns`
  const parts = [base]
  if (row.medianRent != null) parts.push(`Median rent $${row.medianRent.toLocaleString()}/mo`)
  if (row.medianHomeValue != null) {
    parts.push(`Median home $${row.medianHomeValue.toLocaleString()}`)
  }
  return parts.join(' · ')
}

export function zipIncomeSearchRecords(
  rows: IrsZipIncomeRow[],
  taxYear: number,
): UnifiedSearchRecord[] {
  return rows.map((row) => ({
    id: `zip:${row.zip}`,
    kind: 'zip-income' as const,
    title: `${row.zip} · ${row.areaLabel}`,
    subtitle: zipHousingSubtitle(row, taxYear),
    badge: 'ZIP income',
    pay: row.avgAgi,
    records: row.totalReturns,
    secondaryStat: row.medianRent ?? row.avgWages,
    secondaryLabel:
      row.medianRent != null
        ? `Median rent $${row.medianRent.toLocaleString()}/mo`
        : `Avg wages ${row.avgWages.toLocaleString()}`,
    sortKeys: {
      pay: row.avgAgi,
      volume: row.totalReturns,
      title: row.zip,
    },
    detailKey: row.id,
    metroId: row.state === 'NY' || row.state === 'NJ' ? 'nyc' : null,
    searchText: `${row.zip} ${row.areaLabel} ${row.state} zip code irs agi income rent housing census acs`,
  }))
}

export function sportsContractSearchRecords(rows: SportsContractRow[]): UnifiedSearchRecord[] {
  return rows.map((row) => ({
    id: row.id,
    kind: 'sports-contract' as const,
    title: row.playerName,
    subtitle: `${row.league} · ${row.team}${row.position ? ` · ${row.position}` : ''}`,
    badge: row.league,
    pay: row.annualSalary,
    records: row.contractYears ?? null,
    secondaryStat: row.guaranteed ?? row.totalValue ?? null,
    secondaryLabel: row.guaranteed
      ? `Guaranteed ${row.guaranteed.toLocaleString()}`
      : row.totalValue
        ? `Total value ${row.totalValue.toLocaleString()}`
        : null,
    sortKeys: {
      pay: row.annualSalary,
      volume: row.guaranteed ?? row.totalValue ?? 0,
      title: row.playerName.toLowerCase(),
    },
    detailKey: row.id,
    searchText: `${row.playerName} ${row.team} ${row.league} ${row.position ?? ''} contract salary`.toLowerCase(),
  }))
}

export function filterRecords(
  records: UnifiedSearchRecord[],
  dataset: DatasetFilter,
  query: string,
  options?: {
    nyNjSub?: NyNjSubFilter
    jobsSub?: JobsSubFilter
    federalSub?: FederalSubFilter
    unionsSub?: UnionsSubFilter
    sportsSub?: SportsSubFilter
    healthcareSub?: HealthcareSubFilter
    schoolsSub?: SchoolsSubFilter
    politicsSub?: PoliticsSubFilter
    contractsSub?: ContractsSubFilter
  },
): UnifiedSearchRecord[] {
  const q = query.trim().toLowerCase()
  let list = records
  if (dataset === 'compare') return []
  if (dataset !== 'all') {
    list = list.filter((r) => recordBelongsToTab(r, dataset))
  }

  if (dataset === 'nyc' && options?.nyNjSub && options.nyNjSub !== 'all') {
    const subKinds = NY_NJ_SUBFILTER_KINDS[options.nyNjSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }
  if (dataset === 'job' && options?.jobsSub && options.jobsSub !== 'all') {
    const subKinds = JOBS_SUBFILTER_KINDS[options.jobsSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }
  if (dataset === 'union' && options?.unionsSub && options.unionsSub !== 'all') {
    const subKinds = UNIONS_SUBFILTER_KINDS[options.unionsSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }
  if (dataset === 'sports' && options?.sportsSub && options.sportsSub !== 'all') {
    const league = SPORTS_SUBFILTER_LEAGUE[options.sportsSub]
    if (league) list = list.filter((r) => r.badge === league || r.subtitle?.startsWith(`${league} ·`))
  }
  if (dataset === 'federal' && options?.federalSub && options.federalSub !== 'all') {
    const subKinds = FEDERAL_SUBFILTER_KINDS[options.federalSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }
  if (dataset === 'healthcare' && options?.healthcareSub && options.healthcareSub !== 'all') {
    const subKinds = HEALTHCARE_SUBFILTER_KINDS[options.healthcareSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }
  if (dataset === 'schools' && options?.schoolsSub && options.schoolsSub !== 'all') {
    const subKinds = SCHOOLS_SUBFILTER_KINDS[options.schoolsSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }
  if (dataset === 'politics' && options?.politicsSub && options.politicsSub !== 'all') {
    const subKinds = POLITICS_SUBFILTER_KINDS[options.politicsSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }
  if (dataset === 'contracts' && options?.contractsSub && options.contractsSub !== 'all') {
    const subKinds = CONTRACTS_SUBFILTER_KINDS[options.contractsSub]
    if (subKinds) list = list.filter((r) => subKinds.includes(r.kind))
  }

  if (!q) return list
  return list.filter((r) => {
    const hay = r.searchText ?? `${r.title} ${r.subtitle ?? ''} ${r.badge ?? ''}`.toLowerCase()
    return hay.includes(q)
  })
}

/** Hide union sub-pills that would show zero rows for the current query. */
export function visibleUnionsSubFilters(
  records: UnifiedSearchRecord[],
  query: string,
): typeof UNIONS_SUBFILTER_OPTIONS {
  return UNIONS_SUBFILTER_OPTIONS.filter((opt) => {
    if (opt.id === 'all') return true
    return filterRecords(records, 'union', query, {unionsSub: opt.id}).length > 0
  })
}

/** Hide sports league pills with no contracts (e.g. MLS when not ingested). */
export function visibleNyNjSubFilters(
  records: UnifiedSearchRecord[],
  query: string,
): typeof NY_NJ_SUBFILTER_OPTIONS {
  return NY_NJ_SUBFILTER_OPTIONS.filter((opt) => {
    if (opt.id === 'all') return true
    return filterRecords(records, 'nyc', query, {nyNjSub: opt.id}).length > 0
  })
}

export function visibleFederalSubFilters(
  records: UnifiedSearchRecord[],
  query: string,
): typeof FEDERAL_SUBFILTER_OPTIONS {
  return FEDERAL_SUBFILTER_OPTIONS.filter((opt) => {
    if (opt.id === 'all') return true
    return filterRecords(records, 'federal', query, {federalSub: opt.id}).length > 0
  })
}

type RecordFilterOptions = NonNullable<Parameters<typeof filterRecords>[3]>

function visiblePhaseSubFilters<T extends string>(
  options: {id: T; label: string}[],
  dataset: DatasetFilter,
  subKey: keyof RecordFilterOptions,
  records: UnifiedSearchRecord[],
  query: string,
): {id: T; label: string}[] {
  return options.filter((opt) => {
    if (opt.id === ('all' as T)) return true
    return filterRecords(records, dataset, query, {[subKey]: opt.id} as never).length > 0
  })
}

export function visibleHealthcareSubFilters(
  records: UnifiedSearchRecord[],
  query: string,
): typeof HEALTHCARE_SUBFILTER_OPTIONS {
  return visiblePhaseSubFilters(HEALTHCARE_SUBFILTER_OPTIONS, 'healthcare', 'healthcareSub', records, query)
}

export function visibleSchoolsSubFilters(
  records: UnifiedSearchRecord[],
  query: string,
): typeof SCHOOLS_SUBFILTER_OPTIONS {
  return visiblePhaseSubFilters(SCHOOLS_SUBFILTER_OPTIONS, 'schools', 'schoolsSub', records, query)
}

export function visiblePoliticsSubFilters(
  records: UnifiedSearchRecord[],
  query: string,
): typeof POLITICS_SUBFILTER_OPTIONS {
  return visiblePhaseSubFilters(POLITICS_SUBFILTER_OPTIONS, 'politics', 'politicsSub', records, query)
}

export function visibleContractsSubFilters(
  records: UnifiedSearchRecord[],
  query: string,
): typeof CONTRACTS_SUBFILTER_OPTIONS {
  return visiblePhaseSubFilters(
    CONTRACTS_SUBFILTER_OPTIONS,
    'contracts',
    'contractsSub',
    records,
    query,
  )
}

export function visibleSportsSubFilters(
  records: UnifiedSearchRecord[],
  sportsSearchRecords: UnifiedSearchRecord[] | null,
  query: string,
): typeof SPORTS_SUBFILTER_OPTIONS {
  const pool =
    sportsSearchRecords ?? records.filter((r) => r.kind === 'sports-contract')
  return SPORTS_SUBFILTER_OPTIONS.filter((opt) => {
    if (opt.id === 'all') return true
    return filterRecords(pool, 'sports', query, {sportsSub: opt.id}).length > 0
  })
}

export function sortRecords(records: UnifiedSearchRecord[], mode: SortMode): UnifiedSearchRecord[] {
  const out = [...records]
  out.sort((a, b) => {
    const pick = (r: UnifiedSearchRecord) => {
      if (mode === 'volume') return r.sortKeys.volume ?? 0
      if (mode === 'overtime') return r.sortKeys.overtime ?? 0
      if (mode === 'ceoRatio') return r.sortKeys.ceoRatio ?? 0
      if (mode === 'revPerEmp') return r.sortKeys.revPerEmp ?? r.sortKeys.pay ?? 0
      return r.sortKeys.pay ?? 0
    }
    return pick(b) - pick(a) || a.sortKeys.title.localeCompare(b.sortKeys.title)
  })
  return out
}

type HomeBucket =
  | 'ny-nj'
  | 'federal'
  | 'nonprofit'
  | 'jobs'
  | 'company'
  | 'sec-company'
  | 'exec'
  | 'union'
  | 'sports'
  | 'healthcare'
  | 'schools'
  | 'politics'

function homeBucketKind(kind: UnifiedSearchKind): HomeBucket | null {
  if (
    kind === 'nyc-agency' ||
    kind === 'mta-agency' ||
    kind === 'panynj-agency' ||
    kind === 'nj-agency' ||
    kind === 'ny-state-schedule' ||
    kind === 'ny-authorities' ||
    kind === 'ny-authorities-agency' ||
    kind === 'nyc' ||
    kind === 'mta' ||
    kind === 'panynj' ||
    kind === 'nj'
  ) {
    return 'ny-nj'
  }
  if (
    kind === 'federal-agency' ||
    kind === 'federal-congress' ||
    kind === 'federal-judge' ||
    kind === 'federal-usps' ||
    kind === 'federal-bah' ||
    kind === 'federal-military-base-pay'
  ) {
    return 'federal'
  }
  if (kind === 'federal' || kind === 'nonprofit') return kind
  if (kind === 'zip-income') return null
  if (kind === 'job') return 'jobs'
  if (kind === 'prevailing-wage' || kind === 'nj-prevailing-wage' || kind === 'union-scale') {
    return 'union'
  }
  if (kind === 'sec-exec') return 'exec'
  if (kind === 'sports-contract') return 'sports'
  if (kind === 'cms-open-payment' || kind === 'healthcare-bls') return 'healthcare'
  if (kind === 'school-educator' || kind === 'college-scorecard') return 'schools'
  if (kind === 'nyc-campaign' || kind === 'fec-candidate') return 'politics'
  if (kind === 'company' || kind === 'sec-company') {
    return kind === 'sec-company' ? 'sec-company' : 'company'
  }
  return null
}

export function balancedHomeMix(records: UnifiedSearchRecord[], perKind = 7): UnifiedSearchRecord[] {
  const buckets: Record<string, UnifiedSearchRecord[]> = {
    'ny-nj': [],
    jobs: [],
    federal: [],
    nonprofit: [],
    company: [],
    'sec-company': [],
    exec: [],
    union: [],
    sports: [],
    healthcare: [],
    schools: [],
    politics: [],
  }
  for (const r of records) {
    const b = homeBucketKind(r.kind)
    if (!b) continue
    if (buckets[b].length < perKind * 3) buckets[b].push(r)
  }
  for (const k of Object.keys(buckets)) {
    buckets[k].sort((a, b) => (b.sortKeys.pay ?? 0) - (a.sortKeys.pay ?? 0))
  }
  const order: HomeBucket[] = [
    'ny-nj',
    'federal',
    'nonprofit',
    'jobs',
    'union',
    'exec',
    'sports',
    'company',
    'sec-company',
    'healthcare',
    'schools',
    'politics',
  ]
  const out: UnifiedSearchRecord[] = []
  const seen = new Set<string>()
  for (let round = 0; round < perKind; round++) {
    for (const k of order) {
      const row = buckets[k][round]
      if (row && !seen.has(row.id)) {
        seen.add(row.id)
        out.push(row)
      }
    }
  }
  return out
}

export function badgeForKind(kind: UnifiedSearchKind): string {
  switch (kind) {
    case 'company':
      return 'H-1B / SEC'
    case 'job':
      return 'BLS'
    case 'prevailing-wage':
      return 'NYC prevailing'
    case 'nj-prevailing-wage':
      return 'NJ prevailing'
    case 'union-scale':
      return 'Union scale'
    case 'sec-exec':
      return 'SEC exec pay'
    case 'sports-contract':
      return 'Pro sports'
    case 'cms-open-payment':
      return 'Open Payments'
    case 'healthcare-bls':
      return 'Healthcare wages'
    case 'school-educator':
      return 'Educator pay'
    case 'college-scorecard':
      return 'College Scorecard'
    case 'nyc-campaign':
      return 'NYC campaigns'
    case 'fec-candidate':
      return 'FEC'
    case 'nyc':
    case 'nyc-agency':
      return 'NYC'
    case 'mta':
    case 'mta-agency':
      return 'MTA'
    case 'panynj':
    case 'panynj-agency':
      return 'Port Authority'
    case 'nj':
    case 'nj-agency':
      return 'NJ'
    case 'ny-state-schedule':
      return 'NY State scale'
    case 'ny-authorities':
    case 'ny-authorities-agency':
      return 'NY Authorities'
    case 'federal':
    case 'federal-agency':
    case 'federal-congress':
    case 'federal-judge':
    case 'federal-usps':
    case 'federal-bah':
    case 'federal-military-base-pay':
      return 'Federal'
    case 'zip-income':
      return 'IRS ZIP'
    case 'nonprofit':
      return 'NONPROFIT'
    case 'sec-company':
      return 'SEC'
    default:
      return 'Pay'
  }
}

export function nyNjKindsIncludeOvertime(dataset: DatasetFilter): boolean {
  return dataset === 'all' || dataset === 'nyc'
}