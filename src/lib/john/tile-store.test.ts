import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {clearTileMemory, loadTile, realTileUrl, tileMemorySize} from './tile-store'

describe('tile store', () => {
  beforeEach(() => clearTileMemory())
  afterEach(() => vi.restoreAllMocks())

  it('maps the flyover addresses to the real tile servers', () => {
    expect(realTileUrl('jtile://i/12/1560/1204')).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/12/1560/1204',
    )
    expect(realTileUrl('jtile://d/11/603/770')).toBe('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/11/603/770.png')
    expect(() => realTileUrl('https://example.com/1/2/3')).toThrow()
  })

  it('fetches a tile once, then serves it from memory, and hands out separate copies', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]).buffer))
    vi.stubGlobal('fetch', fetchMock)
    const first = await loadTile('jtile://i/5/6/7')
    const second = await loadTile('jtile://i/5/6/7')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect([...new Uint8Array(first)]).toEqual([1, 2, 3])
    expect(first).not.toBe(second)
    expect(tileMemorySize()).toBe(1)
  })

  it('shares one request between callers asking at the same time', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([9]).buffer))
    vi.stubGlobal('fetch', fetchMock)
    await Promise.all([loadTile('jtile://d/3/4/5'), loadTile('jtile://d/3/4/5')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not keep a tile that failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('no', {status: 404})))
    await expect(loadTile('jtile://i/1/1/1')).rejects.toThrow()
    expect(tileMemorySize()).toBe(0)
  })
})
