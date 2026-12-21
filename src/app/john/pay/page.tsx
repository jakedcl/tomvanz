import {JohnPayExplorer} from '@/components/john-pay/JohnPayExplorer'
import type {JohnPayPublicBundle} from '@/components/john-pay/JohnPayExplorer'
import type {
  FederalPayRow,
  IrsZipIncomeIndex,
  JohnPayIndex,
  JohnPayMapLayers,
  NonprofitPayRow,
  NycPayrollRow,
  NyStateSalaryScheduleRow,
  PayCitiesMap,
  PrevailingWageRow,
  RegionalPayrollRow,
  SecCompanyMetrics,
  SportsContractsBundle,
  UnifiedSearchIndex,
} from '@/lib/john-pay/types'
import type {Metadata} from 'next'
import payIndex from '@/data/john-pay/index.json'
import citiesMap from '@/data/john-pay/cities-map.json'
import nycPayroll from '@/data/john-pay/nyc-payroll.json'
import mtaPayroll from '@/data/john-pay/mta-payroll.json'
import panynjPayroll from '@/data/john-pay/panynj-payroll.json'
import njPayroll from '@/data/john-pay/nj-payroll.json'
import prevailingWage from '@/data/john-pay/nyc-prevailing-wage.json'
import nyStateSchedules from '@/data/john-pay/ny-state-salary-schedules.json'
import federalPay from '@/data/john-pay/federal-pay.json'
import federalBatch2 from '@/data/john-pay/federal-batch2.json'
import irsZipIndex from '@/data/john-pay/irs-zip-income-index.json'
import nonprofitPay from '@/data/john-pay/nonprofit-pay.json'
import secCompanyMetrics from '@/data/john-pay/sec-company-metrics.json'
import secExecPay from '@/data/john-pay/sec-exec-pay.json'
import unionScales from '@/data/john-pay/union-scales.json'
import njPrevailingWage from '@/data/john-pay/nj-prevailing-wage.json'
import sportsContracts from '@/data/john-pay/sports-contracts.json'
import searchUnified from '@/data/john-pay/search-unified.json'
import mapLayers from '@/data/john-pay/map-layers.json'

export const metadata: Metadata = {
  title: 'Public Salary Search · John',
  description:
    'Public pay: H-1B (DOL), BLS jobs, NYC & NY MTA payroll, Port Authority, NJ state pay, NYC prevailing wages, NY State scales, federal (OPM), nonprofits (990), SEC.',
  robots: {index: false, follow: false},
}

export default function JohnPayPage() {
  const index = payIndex as unknown as JohnPayIndex
  const nyc = nycPayroll as {
    fiscalYear: number
    sourceUrl: string
    rows: NycPayrollRow[]
  }
  const mta = mtaPayroll as {balanceYear: number; sourceUrl: string; rows: RegionalPayrollRow[]}
  const panynj = panynjPayroll as {calendarYear: number; sourceUrl: string; rows: RegionalPayrollRow[]}
  const nj = njPayroll as {
    stateYear: string
    authorityYear: string
    sources: {state: string; authorities: string}
    rows: RegionalPayrollRow[]
  }
  const prevailing = prevailingWage as {sourceUrl: string; rows: PrevailingWageRow[]}
  const nyState = nyStateSchedules as {fiscalYears: string; rows: NyStateSalaryScheduleRow[]}
  const federal = federalPay as {
    sourceZipUrl?: string
    snapshotMonth?: string
    rows: FederalPayRow[]
  }
  const nonprofit = nonprofitPay as {sourceApi: string; rows: NonprofitPayRow[]}
  const secMetrics = secCompanyMetrics as {companies: SecCompanyMetrics[]}

  const publicBundle: JohnPayPublicBundle = {
    unified: searchUnified as unknown as UnifiedSearchIndex,
    nyc,
    mta,
    panynj,
    nj,
    prevailing,
    nyState,
    federal: {
      sourceLabel: `OPM FedScope civilian employment · ${federal.snapshotMonth ?? 'latest public extract'}`,
      rows: federal.rows,
    },
    nonprofit: {sourceApi: nonprofit.sourceApi, rows: nonprofit.rows},
    secMetrics: {companies: secMetrics.companies},
    secExec: {
      sourceUrl: (secExecPay as {sourceUrl: string}).sourceUrl,
      rows: (secExecPay as {rows: JohnPayPublicBundle['secExec']['rows']}).rows,
    },
    unionScales: {rows: (unionScales as {rows: JohnPayPublicBundle['unionScales']['rows']}).rows},
    njPrevailing: {
      sourceUrl: (njPrevailingWage as {sourceUrl: string}).sourceUrl,
      rows: (njPrevailingWage as {rows: PrevailingWageRow[]}).rows,
    },
    sports: sportsContracts as unknown as SportsContractsBundle,
    federalBatch2: federalBatch2 as JohnPayPublicBundle['federalBatch2'],
    irsZip: irsZipIndex as unknown as IrsZipIncomeIndex,
  }

  return (
    <main className="john-pay-page">
      <JohnPayExplorer
        index={index}
        citiesMap={citiesMap as PayCitiesMap}
        mapLayers={mapLayers as JohnPayMapLayers}
        publicBundle={publicBundle}
      />
    </main>
  )
}