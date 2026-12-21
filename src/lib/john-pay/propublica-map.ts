import type {NonprofitOrgDetail, NonprofitSearchResult} from '@/lib/john-pay/nonprofit-api-types'

const PROPUBLICA_API = 'https://projects.propublica.org/nonprofits/api/v2'

export function propublicaProfileUrl(ein: string): string {
  const digits = ein.replace(/\D/g, '')
  return `https://projects.propublica.org/nonprofits/organizations/${digits}`
}

/** Map ProPublica search.json payload to our API shape. */
export function mapPropublicaSearchHits(
  query: string,
  data: {organizations?: unknown[]},
): NonprofitSearchResult[] {
  const orgs = data.organizations ?? []
  const out: NonprofitSearchResult[] = []
  for (const raw of orgs) {
    if (!raw || typeof raw !== 'object') continue
    const o = raw as Record<string, unknown>
    const ein = o.ein != null ? String(o.ein) : ''
    const name = typeof o.name === 'string' ? o.name : ''
    if (!ein || !name) continue
    out.push({
      ein,
      name,
      city: typeof o.city === 'string' ? o.city : null,
      state: typeof o.state === 'string' ? o.state : null,
      ntee: typeof o.ntee_code === 'string' ? o.ntee_code : null,
      subsection:
        o.subseccd != null
          ? String(o.subseccd)
          : o.subsection_code != null
            ? String(o.subsection_code)
            : null,
      score: typeof o.score === 'number' ? o.score : null,
    })
  }
  return out.slice(0, 25)
}

/** Map ProPublica organizations/:ein.json to detail card fields. */
export function mapPropublicaOrgDetail(
  ein: string,
  data: Record<string, unknown>,
): NonprofitOrgDetail | null {
  const org = data.organization as Record<string, unknown> | undefined
  const filings = (data.filings_with_data as Record<string, unknown>[] | undefined) ?? []
  const filing = filings[0]
  if (!org && !filing) return null

  const name =
    (typeof org?.name === 'string' && org.name) ||
    (typeof (data as {name?: string}).name === 'string' && (data as {name: string}).name) ||
    ''

  return {
    ein: ein.replace(/\D/g, ''),
    name,
    city: typeof org?.city === 'string' ? org.city : null,
    state: typeof org?.state === 'string' ? org.state : null,
    ntee: typeof org?.ntee_code === 'string' ? org.ntee_code : null,
    subsection: org?.subseccd != null ? String(org.subseccd) : null,
    filingYear: filing?.tax_prd_yr != null ? Number(filing.tax_prd_yr) : null,
    totrevenue: filing?.totrevenue != null ? Number(filing.totrevenue) : null,
    totfuncexpns: filing?.totfuncexpns != null ? Number(filing.totfuncexpns) : null,
    totassetsend: filing?.totassetsend != null ? Number(filing.totassetsend) : null,
    compnsatncurrofcr:
      filing?.compnsatncurrofcr != null ? Number(filing.compnsatncurrofcr) : null,
    othrsalwages: filing?.othrsalwages != null ? Number(filing.othrsalwages) : null,
    pdfUrl: typeof filing?.pdf_url === 'string' ? filing.pdf_url : null,
    profileUrl: propublicaProfileUrl(ein),
    source: PROPUBLICA_API,
    officerCompLabel:
      'IRS Form 990: total reported compensation of current officers, directors, trustees, and key employees',
  }
}