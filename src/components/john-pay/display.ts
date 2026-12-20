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