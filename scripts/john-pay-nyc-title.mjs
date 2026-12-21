/** NYC Open Data title cleanup (shared with build + UI). */

export function cleanNycPayrollTitle(raw) {
  let s = String(raw ?? '').trim().replace(/\s+/g, ' ')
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