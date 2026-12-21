/** Title-case a U.S. city name; keeps common particles lower except at start. */
export function titleCaseCity(city: string): string {
  const raw = city.trim().replace(/\s+/g, ' ')
  if (!raw) return raw
  const lowerParticles = new Set(['of', 'the', 'and'])
  return raw
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((part, i) => {
      if (/^\s+$/.test(part) || part === '-') return part
      if (i > 0 && lowerParticles.has(part)) return part
      if (part.length <= 2 && /^[a-z]+$/.test(part)) return part.toUpperCase()
      return part.charAt(0).toUpperCase() + part.slice(1)
    })
    .join('')
}

export function normalizeUsState(state: string): string {
  return state.trim().toUpperCase().slice(0, 2)
}

export function normalizeCityState(city: string, state: string): {city: string; state: string; label: string} | null {
  const st = normalizeUsState(state)
  const c = titleCaseCity(city)
  if (!c || st.length !== 2 || !/^[A-Z]{2}$/.test(st)) return null
  return {city: c, state: st, label: `${c}, ${st}`}
}

export function cityMapId(city: string, state: string): string {
  return `${city}-${state}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}