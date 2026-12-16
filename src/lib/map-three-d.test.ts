import {describe, expect, it} from 'vitest'
import {TERRAIN_DEM_MAX_ZOOM} from './map-three-d'

describe('terrain DEM source', () => {
  it('caps tile requests at z15 (Terrarium max)', () => {
    expect(TERRAIN_DEM_MAX_ZOOM).toBe(15)
  })
})