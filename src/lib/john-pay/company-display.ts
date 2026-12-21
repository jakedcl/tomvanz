const NONPROFIT_ACRONYMS = new Set([
  'NY',
  'NYC',
  'USA',
  'US',
  'MIT',
  'NYU',
  'UCLA',
  'MGH',
  'YMCA',
  'MD',
])

const SMALL_WORDS = new Set(['of', 'for', 'and', 'in', 'the', 'on', 'at', 'to', 'by', 'a', 'an'])

function titleCaseToken(bare: string, wordIdx: number): string {
  const upper = bare.toUpperCase()
  if (NONPROFIT_ACRONYMS.has(upper)) return upper
  if (wordIdx > 0 && SMALL_WORDS.has(bare.toLowerCase())) return bare.toLowerCase()
  if (bare.length <= 2) return upper
  return bare.charAt(0).toUpperCase() + bare.slice(1).toLowerCase()
}

/** IRS / ProPublica org names → readable title case. */
export function formatNonprofitName(raw: string): string {
  const s = raw.trim()
  if (!s) return s
  const letters = s.replace(/[^a-zA-Z]/g, '')
  const base = letters.length >= 4 && letters === letters.toUpperCase() ? s.toLowerCase() : s

  let wordIdx = 0
  const pieces: string[] = []
  for (const segment of base.split(/(\s+|-)/)) {
    if (segment === '-' || /^\s+$/.test(segment)) {
      pieces.push(segment)
      continue
    }
    const words = segment.split(/\s+/).filter(Boolean)
    for (const w of words) {
      const bare = w.replace(/[.,]/g, '')
      const punct = w.slice(bare.length)
      pieces.push((pieces.length > 0 && !/\s$/.test(pieces[pieces.length - 1] ?? '') ? ' ' : '') + titleCaseToken(bare, wordIdx) + punct)
      wordIdx++
    }
  }

  return pieces
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/-([a-z])/g, (_, c) => `-${c.toUpperCase()}`)
    .trim()
}