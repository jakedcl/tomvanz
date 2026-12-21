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
  s = s.replace(/\s{2,}/g, ' ')
  s = s.replace(/\sD\/A\s/gi, ', D/A ')
  s = s.replace(/-\s*D\/A/gi, ', D/A')
  return s.trim()
}

export function formatNycJobTitle(title: string): string {
  return humanizeAgencyLabel(cleanNycPayrollTitle(title))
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

/** Readable casing for DOL-style ALL CAPS labels. */
export function humanizeLabel(value: string): string {
  const raw = value.trim()
  if (!raw) return raw
  const letters = raw.replace(/[^a-zA-Z]/g, '')
  const mostlyUpper = letters.length >= 3 && letters === letters.toUpperCase()
  if (!mostlyUpper) return raw

  const titled = raw
    .toLowerCase()
    .split(/(\s+|,\s*)/)
    .map((part) => {
      if (/^\s+$/.test(part) || /^,\s*$/.test(part)) return part
      const bare = part.replace(/[.,]/g, '')
      if (/^(llc|llp|lp|inc|corp|ltd|plc)$/i.test(bare)) return bare.toUpperCase()
      if (part.length <= 2 && /^[a-z]+$/i.test(bare)) return bare.toUpperCase()
      return part.charAt(0).toUpperCase() + part.slice(1)
    })
    .join('')

  return titled
    .replace(/\bLlc\b/g, 'LLC')
    .replace(/\bLlp\b/g, 'LLP')
    .replace(/\bLp\b/g, 'LP')
    .replace(/\bInc\b/g, 'Inc.')
    .replace(/\bCorp\b/g, 'Corp.')
}

export function roleMatchKey(soc: string, title: string): string {
  const digits = soc.replace(/\D/g, '')
  const six = digits.length >= 6 ? digits.slice(0, 6) : digits.padStart(6, '0')
  return `${six}::${title.trim().toLowerCase()}`
}