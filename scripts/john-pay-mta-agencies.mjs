/** MTA paying_agency codes on data.ny.gov kcjb-nf3e → display labels */
export const MTA_AGENCY_CODES = [
  'NYCTA',
  'LIRRD',
  'MNCRR',
  'MABST',
  'MTABC',
  'BRTUN',
  'SIRTA',
  'MTAHQ',
]

export const MTA_AGENCY_LABEL = {
  NYCTA: 'MTA Subway (NYCTA)',
  LIRRD: 'LIRR',
  MNCRR: 'Metro-North',
  MABST: 'MTA Bridges & Tunnels',
  MTABC: 'MTA Bus',
  BRTUN: 'MTA Bridges & Tunnels (BRTUN)',
  SIRTA: 'Staten Island Railway',
  MTAHQ: 'MTA Headquarters',
}

export function mtaAgencyLabel(code) {
  return MTA_AGENCY_LABEL[code] ?? code
}