import {describe, expect, it} from 'vitest'
import {lineFocusKind} from './map-selection-dim'

describe('lineFocusKind', () => {
  it('is set only for flight and track selections', () => {
    expect(lineFocusKind({kind: 'flight', id: 'f1'})).toBe('flight')
    expect(lineFocusKind({kind: 'track', id: 't1'})).toBe('track')
    expect(lineFocusKind({kind: 'pin', id: 'p1'})).toBeNull()
    expect(lineFocusKind(null)).toBeNull()
  })
})