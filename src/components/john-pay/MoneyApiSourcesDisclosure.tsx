'use client'

import {MoneyApiDropdown} from '@/components/john-pay/money-api-dropdown'

const SOURCE_GROUPS: {heading: string; items: string[]}[] = [
  {
    heading: 'Companies & Execs',
    items: [
      'DOL H-1B LCA disclosures (FY2026 Q4)',
      'SEC EDGAR XBRL company facts',
      'SEC CEO/PEO comp (CY2025/2026)',
    ],
  },
  {
    heading: 'Jobs & Unions',
    items: [
      'BLS OEWS wage data',
      'BEA Regional Price Parities (metro & state)',
      'NYC Comptroller FY2026–27 prevailing wages (§220/§230)',
      'FDNY, UPS Teamsters, and UAW-GM scales',
    ],
  },
  {
    heading: 'NY / NJ',
    items: [
      'NYC Citywide Payroll',
      'MTA payroll',
      'Port Authority (Q4 2025)',
      'NJ State & Authorities payroll',
      'NY Open Data Public Authorities',
      'NY State OER/Civil Service scales (Troopers, PEF, CSEA)',
    ],
  },
  {
    heading: 'Federal',
    items: [
      'OPM federal payroll',
      'U.S. Senate & House SOD (2026)',
      'U.S. Courts judicial pay',
      'USPS (APWU & NALC)',
      '2026 DFAS Military Base Pay',
      '2026 Military BAH',
    ],
  },
  {
    heading: 'By ZIP',
    items: [
      'IRS SOI Tax Year 2023 ZIP AGI brackets',
      'Census 2024 ACS 5-year median rent & home values',
      'Census ZCTA centroids',
    ],
  },
  {
    heading: 'Healthcare',
    items: ['CMS Open Payments', 'BLS OEWS clinical & hospital pay'],
  },
  {
    heading: 'Schools',
    items: [
      'NYC & NJ public educator/school payroll',
      'U.S. Dept. of Education College Scorecard',
    ],
  },
  {
    heading: 'Politics',
    items: [
      'NYC Campaign Finance Board (NYC Open Data)',
      'FEC federal campaign finance bulk totals',
    ],
  },
  {
    heading: 'City & Federal Contracts',
    items: ['USASpending.gov federal contract awards & contractors', 'Checkbook NYC city contracts'],
  },
  {
    heading: 'Sports & Nonprofits',
    items: ['NFL & NBA active contracts', 'ProPublica IRS 990 nonprofits'],
  },
]

/** Official source list for Money API (matches john-pay manifest datasets). */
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
  'Official public data only · DOL H-1B · SEC · BLS · BEA · NYC/NY/NJ Open Data · PANYNJ · NYC Comptroller · NY OER · OPM · U.S. Senate & House · U.S. Courts · USPS · DFAS · IRS SOI · Census ACS · CMS Open Payments · College Scorecard · NYC CFB · FEC · USASpending · Checkbook NYC · NFL/NBA · ProPublica 990'