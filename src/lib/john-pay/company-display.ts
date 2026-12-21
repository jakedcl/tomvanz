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

function titleCaseWord(bare: string, wordIdx: number): string {
  const upper = bare.toUpperCase()
  if (NONPROFIT_ACRONYMS.has(upper)) return upper
  if (wordIdx > 0 && SMALL_WORDS.has(bare.toLowerCase())) return bare.toLowerCase()
  if (bare.length <= 2) return upper
  return bare.charAt(0).toUpperCase() + bare.slice(1).toLowerCase()
}

function titleCaseHyphenatedWord(word: string, wordIdxStart: number): {text: string; nextIdx: number} {
  let idx = wordIdxStart
  const parts = word.split('-').map((part) => {
    const bare = part.replace(/[.,]/g, '')
    const punct = part.slice(bare.length)
    const t = titleCaseWord(bare, idx)
    idx++
    return t + punct
  })
  return {text: parts.join('-'), nextIdx: idx}
}

/** IRS / ProPublica org names → readable title case. */
export function formatNonprofitName(raw: string): string {
  let s = raw.trim().replace(/\s*-\s*/g, '-')
  if (!s) return s
  const letters = s.replace(/[^a-zA-Z]/g, '')
  if (letters.length >= 4 && letters === letters.toUpperCase()) {
    s = s.toLowerCase()
  }

  let wordIdx = 0
  const words = s.split(/\s+/).filter(Boolean)
  const out = words.map((word) => {
    const {text, nextIdx} = titleCaseHyphenatedWord(word, wordIdx)
    wordIdx = nextIdx
    return text
  })

  let result = out.join(' ')
  result = result.replace(/^St\s+(?!\.)/i, "St. ")
  result = result.replace(/^ST\s+/i, 'St. ')
  result = result.replace(/\bChildrens\b/g, "Children's")
  return result
}