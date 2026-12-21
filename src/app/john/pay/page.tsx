import {JohnPayExplorer} from '@/components/john-pay/JohnPayExplorer'
import type {JohnPayPublicBundle} from '@/components/john-pay/JohnPayExplorer'
import type {
  BeaRppSnapshot,
  FederalPayRow,
  JohnPayIndex,
  NonprofitPayRow,
  NycPayrollRow,
  PayCitiesMap,
  SecCompanyMetrics,
  UnifiedSearchIndex,
} from '@/lib/john-pay/types'
import type {Metadata} from 'next'
import payIndex from '@/data/john-pay/index.json'
import citiesMap from '@/data/john-pay/cities-map.json'
import beaRpp from '@/data/john-pay/bea-rpp.json'
import nycPayroll from '@/data/john-pay/nyc-payroll.json'
import federalPay from '@/data/john-pay/federal-pay.json'
import nonprofitPay from '@/data/john-pay/nonprofit-pay.json'
import secCompanyMetrics from '@/data/john-pay/sec-company-metrics.json'
import searchUnified from '@/data/john-pay/search-unified.json'

export const metadata: Metadata = {
  title: 'Public Salary Search · John',
  description:
    'Search verified U.S. public pay: H-1B (DOL), BLS wages, NYC payroll, federal salaries (OPM), nonprofits (990), and SEC company metrics.',
  robots: {index: false, follow: false},
}

export default function JohnPayPage() {
  const index = payIndex as unknown as JohnPayIndex
  const bea = beaRpp as unknown as BeaRppSnapshot
  const nyc = nycPayroll as {
    fiscalYear: number
    sourceUrl: string
    rows: NycPayrollRow[]
  }
  const federal = federalPay as {
    sourceZipUrl?: string
    snapshotMonth?: string
    rows: FederalPayRow[]
  }
  const nonprofit = nonprofitPay as {sourceApi: string; rows: NonprofitPayRow[]}
  const secMetrics = secCompanyMetrics as {companies: SecCompanyMetrics[]}

  const publicBundle: JohnPayPublicBundle = {
    unified: searchUnified as unknown as UnifiedSearchIndex,
    bea,
    nyc,
    federal: {
      sourceLabel: `OPM FedScope civilian employment · ${federal.snapshotMonth ?? 'latest public extract'}`,
      rows: federal.rows,
    },
    nonprofit: {sourceApi: nonprofit.sourceApi, rows: nonprofit.rows},
    secMetrics: {companies: secMetrics.companies},
  }

  return (
    <main className="john-pay-page">
      <JohnPayExplorer index={index} citiesMap={citiesMap as PayCitiesMap} publicBundle={publicBundle} />
    </main>
  )
}