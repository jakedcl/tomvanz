const AGENCY_ACRONYMS = new Set([
  'NYC',
  'NYPD',
  'FDNY',
  'NYCHA',
  'VA',
  'NASA',
  'IRS',
  'FAA',
  'SEC',
  'FBI',
  'CDC',
  'NIH',
  'DOE',
  'DEP',
  'EMT',
  'RN',
  'LPN',
  'HVAC',
  'IT',
  'MTA',
  'US',
  'USA',
  'U.S.',
  'LLC',
  'LLP',
  'LP',
  'INC',
  'CORP',
])

/** Strip OPM FedScope-style agency prefixes (e.g. `AG11-FOREST SERVICE`). */
export function formatFederalAgencyLabel(agency: string): string {
  if (agency.trim().toUpperCase() === 'NASA') return 'NASA'
  let s = agency.replace(/\r/g, '').trim()
  if (/^[A-Z0-9]{2,5}-/.test(s)) s = s.replace(/^[A-Z0-9]{2,5}-/, '')
  return humanizeAgencyLabel(s)
}

/** NYC / civic agency names stored in ALL CAPS. */
export function formatNycAgencyLabel(agency: string): string {
  return humanizeAgencyLabel(agency.trim())
}

export function formatFederalOccupationLabel(occupation: string): string {
  const s = occupation.trim().replace(/^\d+-/, '')
  return humanizeAgencyLabel(s)
}

/** Strip leaked civil-service codes (D/A, trailing hyphens, double spaces). */
export function cleanNycPayrollTitle(raw: string): string {
  let s = raw.trim().replace(/\s+/g, ' ')
  s = s.replace(/-\s*$/g, '')
  s = s.replace(/\s+-\s+NON\s+SUPVR/gi, ', Non-Supervisory')
  s = s.replace(/-\s*D\/A/gi, ', ')
  s = s.replace(/,?\s*D\/A\s*/gi, ', ')
  s = s.replace(/\bSTt\b/gi, '')
  s = s.replace(/\bNDd\b/gi, '')
  s = s.replace(/\b(\d+)\s*(ST|ND|RD|TH)\s+GR\b/gi, (_, d, o) => `${d}${o.toLowerCase()} Grade`)
  s = s.replace(/\bSTt\s+GR\b/gi, '')
  s = s.replace(/,?\s*\bST\s+GR\b/gi, '')
  s = s.replace(/\bSERGEANT\s*-\s*$/gi, 'SERGEANT')
  s = s.replace(/\s+,/g, ',')
  s = s.replace(/,\s*,/g, ',')
  s = s.replace(/,\s+/g, ', ')
  s = s.replace(/\s{2,}/g, ' ')
  return s.trim().replace(/,\s*$/g, '')
}

export function formatNycJobTitle(title: string): string {
  return humanizeAgencyLabel(cleanNycPayrollTitle(title))
}

const NJ_TITLE_ACRONYMS = new Set(['NJ', 'DOT', 'IT', 'RN', 'LPN', 'MD', 'CEO', 'CFO', 'HR'])
const NJ_ROMAN = new Set(['I', 'II', 'III', 'IV'])

/** NJ Open Data titles are often ALL CAPS with grade numbers and acronyms. */
export function formatNjJobTitle(title: string): string {
  const raw = title.trim().replace(/\s+/g, ' ')
  if (!raw) return raw
  const letters = raw.replace(/[^a-zA-Z]/g, '')
  const mostlyUpper = letters.length >= 3 && letters === letters.toUpperCase()
  if (!mostlyUpper) return humanizeLabel(raw)

  const smallWords = new Set(['of', 'and', 'the', 'for', 'in', 'on', 'at', 'to', 'by'])
  return raw
    .split(/\s+/)
    .map((word, i) => {
      const bare = word.replace(/[^a-zA-Z]/g, '')
      const punct = word.replace(/[a-zA-Z]/g, '')
      const up = bare.toUpperCase()
      if (NJ_ROMAN.has(up)) return up + punct
      if (NJ_TITLE_ACRONYMS.has(up)) return up + punct
      if (i > 0 && smallWords.has(bare.toLowerCase())) return bare.toLowerCase() + punct
      if (bare.length <= 2 && bare.length > 0 && !/^\d+$/.test(bare)) return up + punct
      if (/^\d+$/.test(bare)) return bare + punct
      return bare.charAt(0).toUpperCase() + bare.slice(1).toLowerCase() + punct
    })
    .join(' ')
}

export function formatFederalAgencyDisplayKey(key: string): string {
  if (key === 'NASA') return 'NASA'
  return humanizeAgencyLabel(key)
}

function humanizeAgencyLabel(raw: string): string {
  if (!raw) return raw
  let s = raw.trim()
  const letters = s.replace(/[^a-zA-Z]/g, '')
  let mostlyUpper = letters.length >= 3 && letters === letters.toUpperCase()
  if (!mostlyUpper && /\b(OF|AND|FOR|THE|IN|AT|TO|BY|ON)\b/.test(s)) {
    s = s.toUpperCase()
    mostlyUpper = true
  }
  if (!mostlyUpper) return s

  const smallWords = new Set(['of', 'and', 'the', 'for', 'in', 'on', 'at', 'to', 'by'])
  const words = s.toLowerCase().split(/\s+/)
  return words
    .map((word, i) => {
      const bare = word.replace(/[^a-z]/gi, '')
      const punct = word.slice(bare.length)
      const upperBare = bare.toUpperCase()
      if (AGENCY_ACRONYMS.has(upperBare)) {
        if (upperBare === 'INC') return 'Inc.' + punct
        return upperBare + punct
      }
      if (i > 0 && smallWords.has(bare)) return bare + punct
      if (bare.length <= 2 && bare.length > 0) return upperBare + punct
      return bare.charAt(0).toUpperCase() + bare.slice(1) + punct
    })
    .join(' ')
}

const COMPANY_ACRONYMS = new Set([
  'NY',
  'NYC',
  'US',
  'USA',
  'PC',
  'LLC',
  'LLP',
  'LP',
  'INC',
  'CORP',
  'LTD',
  'PLC',
  'NA',
  'U.S.',
])

/** Readable casing for DOL-style ALL CAPS company / role labels. */
export function humanizeLabel(value: string): string {
  const raw = value.trim()
  if (!raw) return raw
  const letters = raw.replace(/[^a-zA-Z]/g, '')
  const mostlyUpper = letters.length >= 3 && letters === letters.toUpperCase()
  if (!mostlyUpper) return fixCompanyCasingArtifacts(raw)

  const smallWords = new Set(['of', 'and', 'the', 'for', 'in', 'on', 'at', 'to', 'by'])
  const tokens = raw.toLowerCase().split(/(\s+|,\s*)/)
  let wordIdx = 0
  const titled = tokens
    .map((token) => {
      if (/^\s+$/.test(token) || /^,\s*$/.test(token)) return token
      const trimmed = token.replace(/\s+$/, '')
      if (/^n\.a\.?$/i.test(trimmed)) {
        wordIdx++
        return token.includes(',') ? 'N.A.,' : 'N.A.'
      }
      const bare = token.replace(/[^a-z]/gi, '')
      const punct = token.replace(/[a-z]/gi, '')
      if (/^(llc|llp|lp|inc|corp|ltd|plc|pc)$/i.test(bare)) {
        wordIdx++
        const tail = punct.replace(/^\.+/, '')
        if (/^inc$/i.test(bare)) return `Inc.${tail}`
        if (/^corp$/i.test(bare)) return `Corp.${tail}`
        return bare.toUpperCase() + punct
      }
      if (COMPANY_ACRONYMS.has(bare.toUpperCase())) {
        wordIdx++
        return bare.toUpperCase() + punct
      }
      if (wordIdx > 0 && smallWords.has(bare)) {
        wordIdx++
        return bare + punct
      }
      wordIdx++
      if (bare.length <= 2 && bare.length > 0) return bare.toUpperCase() + punct
      return bare.charAt(0).toUpperCase() + bare.slice(1) + punct
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()

  return fixCompanyCasingArtifacts(titled)
}

function fixCompanyCasingArtifacts(s: string): string {
  return s
    .replace(/\b(Inc|Corp|Ltd)\.+\./gi, (_, abbr: string) => `${abbr}.`)
  .replace(/\.{2,}/g, '.')
    .replace(/\bN\.A\.{2,}\b/g, 'N.A.')
    .replace(/\bBank\s+OF\b/g, 'Bank of')
    .replace(/\bGroup\s+OF\b/g, 'Group of')
    .replace(/\bOF\s+(?=[A-Z]{2}\b)/g, 'of ')
    .replace(/\s+OF\s+/g, ' of ')
}

export function roleMatchKey(soc: string, title: string): string {
  const digits = soc.replace(/\D/g, '')
  const six = digits.length >= 6 ? digits.slice(0, 6) : digits.padStart(6, '0')
  return `${six}::${title.trim().toLowerCase()}`
}