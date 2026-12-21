/** Client-safe shapes returned from /api/john/pay/nonprofits routes. */

export type NonprofitSearchResult = {
  ein: string
  name: string
  city: string | null
  state: string | null
  ntee: string | null
  subsection: string | null
  score: number | null
}

export type NonprofitSearchResponse = {
  query: string
  results: NonprofitSearchResult[]
  source: string
}

export type NonprofitOrgDetail = {
  ein: string
  name: string
  city: string | null
  state: string | null
  ntee: string | null
  subsection: string | null
  filingYear: number | null
  totrevenue: number | null
  totfuncexpns: number | null
  totassetsend: number | null
  compnsatncurrofcr: number | null
  othrsalwages: number | null
  pdfUrl: string | null
  profileUrl: string
  source: string
  officerCompLabel: string
}