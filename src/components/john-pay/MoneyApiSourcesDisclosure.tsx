'use client'

import {MoneyApiDropdown} from '@/components/john-pay/money-api-dropdown'

const SOURCE_GROUPS: {heading: string; items: string[]}[] = [
  {
    heading: 'Companies & Execs',
    items: [
      'U.S. DOL H-1B Labor Condition Application disclosures (FY2026 Q4)',
      'SEC EDGAR XBRL company facts (revenue, headcount)',
      'SEC DEF 14A named executive officer compensation (latest filings in index)',
    ],
  },
  {
    heading: 'Jobs',
    items: [
      'BLS Occupational Employment and Wage Statistics (OEWS official time-series bulk)',
      'BEA Regional Price Parities (metro & state)',
    ],
  },
  {
    heading: 'Unions & prevailing wage',
    items: [
      'NYC Comptroller prevailing wage schedule FY2026–2027 (§220 / §230)',
      'FDNY firefighter ladder & promotion maximums (joinfdny.com)',
      'UPS–Teamsters national wage progression PDF (2023–2028 tentative agreement)',
      'UAW–GM hourly contract highlighter PDF',
    ],
  },
  {
    heading: 'NY / NJ public payroll',
    items: [
      'NYC Citywide Payroll (NYC Open Data)',
      'MTA payroll (data.ny.gov)',
      'Port Authority of NY & NJ payroll (Q4 2025 YTD)',
      'New Jersey state & authority payroll (NJ Open Data)',
      'New York State public authority payroll (NY Open Data)',
    ],
  },
  {
    heading: 'NY State & NYC civil service schedules',
    items: [
      'NY OER PEF salary schedule (effective March 26, 2026)',
      'NY OER CSEA salary schedule (effective March 26, 2026)',
      'NY OER State Police Trooper schedule (effective April 1, 2025)',
      'NYC DCAS NYPD Police Officer notice of examination (published start & 5½-year pay)',
      'NYC DCAS DSNY Sanitation Worker notice of examination (published milestones)',
    ],
  },
  {
    heading: 'Federal civilian & postal',
    items: [
      'OPM FedScope FACTDATA (civilian employment & pay)',
      'OPM 2026 General Schedule pay tables (GS-1–GS-15, base & NYC-Newark locality)',
      'U.S. Senate statutory salaries',
      'U.S. House Statement of Disbursements (July–Sept 2026)',
      'U.S. Courts judicial compensation (2026)',
      'USPS APWU regular employee pay scales (effective Nov 14, 2026)',
      'USPS NALC city carrier pay chart (March 7, 2026)',
    ],
  },
  {
    heading: 'Military pay',
    items: [
      '2026 DFAS military basic pay (enlisted, warrant & officer grades)',
      '2026 Defense Travel Management Office military BAH rates',
    ],
  },
  {
    heading: 'By ZIP',
    items: [
      'IRS Statistics of Income ZIP code AGI (tax year 2023)',
      'U.S. Census Bureau ACS 5-year estimates: median rent & home value (2024 release)',
      'Census Gazetteer ZCTA centroids',
    ],
  },
  {
    heading: 'Healthcare',
    items: [
      'CMS Open Payments (2024 program year)',
      'BLS OEWS healthcare & hospital occupations (NY metro & U.S.)',
    ],
  },
  {
    heading: 'Schools',
    items: [
      'NYC & NJ public educator and university payroll (official open payroll feeds)',
      'UFT NYC public school teacher salary schedule (effective Sept. 14, 2025 — uft.org)',
      'U.S. Dept. of Education College Scorecard',
    ],
  },
  {
    heading: 'Politics',
    items: [
      'NYC Campaign Finance Board candidate totals (NYC Open Data)',
      'FEC federal campaign finance bulk summaries',
    ],
  },
  {
    heading: 'Contracts',
    items: [
      'USASpending.gov federal contract awards & recipients (FY2025)',
      'Checkbook NYC registered contracts (FY2024)',
    ],
  },
  {
    heading: 'Sports & nonprofits',
    items: [
      'NFL & NBA active player contracts (public salary datasets)',
      'ProPublica Nonprofit Explorer (IRS Form 990)',
    ],
  },
]

/** Official source list for Money API (aligned with `manifest.json` datasets). */
export function MoneyApiSourcesDisclosure() {
  return (
    <MoneyApiDropdown label="Sources" className="jp-sources-dropdown" menuAriaLabel="Official data sources">
      <div className="jp-sources-panel" role="region">
        <ul className="jp-sources-groups">
          {SOURCE_GROUPS.map((group) => (
            <li key={group.heading} className="jp-sources-group">
              <p className="jp-sources-group-heading">{group.heading}</p>
              <ul className="jp-sources-items">
                {group.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </MoneyApiDropdown>
  )
}

export const MONEY_API_FOOTER_SOURCES =
  'Official public data only · DOL H-1B FY2026 · SEC EDGAR · BLS OEWS · BEA RPP · NYC Comptroller FY2026–27 · FDNY · UPS Teamsters · UAW–GM · NYC/NY/NJ Open Data · PANYNJ · NY OER (PEF/CSEA/Troopers) · NYC DCAS · OPM FedScope · OPM GS 2026 · Congress · U.S. Courts · USPS APWU/NALC · DFAS 2026 · BAH 2026 · IRS SOI TY2023 · Census ACS 2024 · CMS Open Payments · College Scorecard · NYC CFB · FEC · USASpending FY2025 · Checkbook NYC · NFL/NBA · ProPublica 990'