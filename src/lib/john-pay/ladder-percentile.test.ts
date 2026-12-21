import {describe, expect, it} from 'vitest'
import {formatOrdinal, placementOnLadder} from '@/lib/john-pay/ladder-percentile'

describe('formatOrdinal', () => {
  it('uses 1st/2nd/3rd and 11th–13th', () => {
    expect(formatOrdinal(1)).toBe('1st')
    expect(formatOrdinal(2)).toBe('2nd')
    expect(formatOrdinal(3)).toBe('3rd')
    expect(formatOrdinal(11)).toBe('11th')
    expect(formatOrdinal(12)).toBe('12th')
    expect(formatOrdinal(13)).toBe('13th')
    expect(formatOrdinal(21)).toBe('21st')
    expect(formatOrdinal(22)).toBe('22nd')
    expect(formatOrdinal(23)).toBe('23rd')
    expect(formatOrdinal(61)).toBe('61st')
  })
})

describe('placementOnLadder', () => {
  const ladder = {p10: 100_000, p25: 120_000, median: 150_000, p75: 180_000, p90: 200_000, employment: 1}

  it('uses correct ordinals in mid-ladder copy', () => {
    expect(placementOnLadder(116_000, ladder).label).toContain('22nd percentile')
    expect(placementOnLadder(165_000, ladder).label).toMatch(/6\d(rd|th) percentile/)
  })
})