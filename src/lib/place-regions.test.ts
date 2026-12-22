import {describe, expect, it} from 'vitest'
import {regionsAt, withRegions} from './place-regions'

describe('regionsAt', () => {
  it('names the state first, then the finer places', () => {
    expect(regionsAt(-73.82, 44.11)).toEqual(['New York', 'NY', 'Essex County', 'Adirondacks'])
    expect(regionsAt(-72.79, 43.63)).toEqual(['Vermont', 'VT', 'Rutland County', 'Green Mountains'])
  })

  it('uses borough names in New York City', () => {
    expect(regionsAt(-74.1, 40.6)).toEqual(['New York', 'NY', 'Staten Island', 'New York City', 'NYC'])
    expect(regionsAt(-73.97, 40.78)).toContain('Manhattan')
  })

  it('knows Puerto Rico and Quebec', () => {
    expect(regionsAt(-65.8, 18.3)[0]).toBe('Puerto Rico')
    expect(regionsAt(-74.59, 46.21)).toEqual(['Quebec', 'QC', 'Canada'])
  })

  it('takes the nearest shore for a spot just off the coast, and nothing far out at sea', () => {
    expect(regionsAt(-74.0, 40.18)[0]).toBe('New Jersey')
    expect(regionsAt(-60, 35)).toEqual([])
  })
})

it('lists every state a route passes through', () => {
  const coordinates = JSON.stringify([[-74.1, 40.6], [-74.15, 40.62], [-74.4, 40.6]])
  const data = withRegions({
    name: '',
    pins: [],
    flights: [],
    tracks: [{_id: 't', title: 'x', activity: 'bike', route: {type: 'LineString', coordinates}}],
  })
  expect(data.tracks[0]!.regions).toEqual(expect.arrayContaining(['New York', 'New Jersey', 'Staten Island']))
})
