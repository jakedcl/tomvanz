/** Collapse NJ Open Data department / authority names into explorer agency cards. */

export function njStateAgencyCard(department) {
  const u = String(department ?? '')
    .trim()
    .toUpperCase()
  if (!u) return 'NJ State Government'
  if (/STATE POLICE|LAW AND PUBLIC SAFETY|DIVISION OF STATE POLICE/.test(u)) {
    return 'NJ State Police / Law & Public Safety'
  }
  if (/TRANSPORTATION/.test(u)) return 'NJ Department of Transportation'
  if (/TREASURY/.test(u)) return 'NJ Department of the Treasury'
  if (/CORRECTIONS|CORRECTIONAL/.test(u)) return 'NJ Department of Corrections'
  if (/HUMAN SERVICES/.test(u)) return 'NJ Department of Human Services'
  if (/HEALTH/.test(u)) return 'NJ Department of Health'
  if (/EDUCATION/.test(u)) return 'NJ Department of Education'
  if (/ENVIRONMENTAL PROTECTION/.test(u)) return 'NJ Department of Environmental Protection'
  if (/MOTOR VEHICLE/.test(u)) return 'NJ Motor Vehicle Commission'
  return toTitleCase(department)
}

export function njAuthorityAgencyCard(authorityName) {
  const u = String(authorityName ?? '')
    .trim()
    .toUpperCase()
  if (/NEW JERSEY TRANSIT/.test(u)) return 'NJ Transit'
  if (/TURNPIKE/.test(u)) return 'NJ Turnpike Authority'
  if (/SOUTH JERSEY TRANSPORTATION/.test(u)) return 'NJ South Jersey Transportation Authority'
  if (/ECONOMIC DEVELOPMENT/.test(u)) return 'NJ Economic Development Authority'
  if (/HOUSING|MORTGAGE/.test(u)) return 'NJ Housing & Mortgage Finance Agency'
  return toTitleCase(authorityName)
}

function toTitleCase(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}