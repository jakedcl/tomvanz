/** Shared NYC / federal agency alias tokens for search-unified index build. */

export const NASA_AGENCY_KEY = 'NASA'

/** @param {string} agysub @param {string} [agencyField] */
export function federalAgencyGroupKey(agysub, agencyField) {
  if (agysub?.startsWith('NN')) return NASA_AGENCY_KEY
  return federalAgencyStorageKey(agencyField ?? '')
}

/** @param {string} agencyField */
export function federalAgencyStorageKey(agencyField) {
  let s = String(agencyField ?? '').replace(/\r/g, '').trim()
  if (/^[A-Z0-9]{2,5}-/.test(s)) s = s.replace(/^[A-Z0-9]{2,5}-/, '')
  return s.trim().toUpperCase()
}

/** NYC `agency` field from nyc-payroll.json → extra search tokens */
export const NYC_AGENCY_ALIASES = {
  'POLICE DEPARTMENT': ['nypd', 'police', 'police department'],
  'FIRE DEPARTMENT': ['fdny', 'fire', 'fire department'],
  'DEPARTMENT OF SANITATION': ['dsny', 'sanitation', 'department of sanitation'],
  'DEPT OF ED PEDAGOGICAL': ['doe', 'nyc doe', 'department of education', 'schools'],
  'DEPARTMENT OF EDUCATION ADMIN': ['doe admin', 'nyc doe admin'],
  'DEPT OF ENVIRONMENT PROTECTION': ['dep', 'department of environmental protection', 'water'],
  'NYC HOUSING AUTHORITY': ['nycha', 'housing authority'],
  'DEPARTMENT OF TRANSPORTATION': ['dot', 'nyc dot', 'transportation department'],
  'DEPT OF HEALTH/MENTAL HYGIENE': ['dohmh', 'health department', 'h+h', 'health and hospitals'],
  'HRA/DEPT OF SOCIAL SERVICES': ['hra', 'human resources administration', 'social services'],
  'DEPT OF PARKS & RECREATION': ['parks', 'nyc parks'],
  'DEPARTMENT OF CORRECTION': ['doc', 'corrections', 'rikers'],
  'DEPARTMENT OF FINANCE': ['dof', 'finance department'],
  'ADMIN FOR CHILDREN\'S SVCS': ['acs', 'childrens services'],
  'DEPT. OF HOMELESS SERVICES': ['dhs', 'homeless services'],
  'OFFICE OF EMERGENCY MANAGEMENT': ['oem', 'emergency management'],
  'DISTRICT ATTORNEY-MANHATTAN': ['manhattan da', 'district attorney manhattan'],
  'DISTRICT ATTORNEY KINGS COUNTY': ['brooklyn da', 'kings county da'],
  'CITY COUNCIL': ['city council', 'council'],
  'LAW DEPARTMENT': ['nyc law', 'corporation counsel'],
}

/** Federal agency storage key → extra search tokens */
export const FEDERAL_AGENCY_ALIASES = {
  [NASA_AGENCY_KEY]: [
    'nasa',
    'national aeronautics and space administration',
    'space center',
    'johnson space center',
    'goddard',
    'kennedy space',
    'ames research',
    'langley research',
    'marshall space',
    'armstrong flight research',
    'stennis space center',
  ],
  'VETERANS HEALTH ADMINISTRATION': ['va', 'veterans affairs', 'veterans health'],
  'FEDERAL AVIATION ADMINISTRATION': ['faa', 'aviation administration'],
  'INTERNAL REVENUE SERVICE': ['irs', 'internal revenue'],
  'FOREST SERVICE': ['forest service', 'usfs'],
  'SECURITIES AND EXCHANGE COMMISSION': ['sec', 'securities and exchange'],
  'FEDERAL BUREAU OF INVESTIGATION': ['fbi'],
  'FOOD AND DRUG ADMINISTRATION': ['fda'],
  'CENTERS FOR DISEASE CONTROL AND PREVENTION': ['cdc'],
  'NATIONAL INSTITUTES OF HEALTH': ['nih'],
  'NATIONAL OCEANIC AND ATMOSPHERIC ADMINISTRATION': ['noaa'],
  'ENVIRONMENTAL PROTECTION AGENCY': ['epa'],
  'SOCIAL SECURITY ADMINISTRATION': ['ssa', 'social security'],
  'NATIONAL PARK SERVICE': ['nps', 'national parks'],
  'DEPARTMENT OF STATE': ['state department', 'dos'],
  'U.S. CENSUS BUREAU': ['census', 'census bureau'],
  'PATENT AND TRADEMARK OFFICE': ['uspto', 'pto'],
  'SMALL BUSINESS ADMINISTRATION': ['sba'],
  'INDIAN HEALTH SERVICE': ['ihs'],
  'GEOLOGICAL SURVEY': ['usgs', 'geological survey'],
  'FOOD SAFETY AND INSPECTION SERVICE': ['fsis'],
  'NATURAL RESOURCES CONSERVATION SERVICE': ['nrcs'],
  'U.S. ARMY CORPS OF ENGINEERS': ['usace', 'army corps of engineers'],
}

/**
 * @param {string} agencyKey
 * @param {Record<string, string[]>} aliasMap
 * @param {string[]} kindTags
 */
export function buildAgencySearchText(agencyKey, aliasMap, kindTags) {
  const key = agencyKey.trim()
  const aliases = aliasMap[key] ?? aliasMap[federalAgencyStorageKey(key)] ?? []
  const human = key.toLowerCase()
  return [human, ...aliases, ...kindTags].filter(Boolean).join(' ')
}