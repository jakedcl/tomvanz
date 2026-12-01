/**
 * Map tiles for the flyover, kept where the page can rely on them. MapLibre asks for tiles through the `jtile`
 * protocol; each is served from memory if it was seen lately, else from the browser's Cache Storage (which also
 * survives closing the page), else fetched once and stored. The browser's own HTTP cache is not relied on, since
 * it can drop or revalidate what it was handed.
 */
export const TILE_PROTOCOL = 'jtile'

const IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ELEVATION = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'

/** Templates MapLibre and the prefetcher use; `i` is imagery, `d` is elevation. */
export const IMAGERY_TEMPLATE = `${TILE_PROTOCOL}://i/{z}/{y}/{x}`
export const ELEVATION_TEMPLATE = `${TILE_PROTOCOL}://d/{z}/{x}/{y}`

/** The real address of a `jtile://` tile. */
export function realTileUrl(url: string): string {
  const match = /^jtile:\/\/([id])\/(\d+)\/(\d+)\/(\d+)/.exec(url)
  if (!match) throw new Error(`Not a flyover tile: ${url}`)
  const [, kind, a, b, c] = match
  // Imagery is z/y/x in the URL; elevation is z/x/y.
  return kind === 'i'
    ? IMAGERY.replace('{z}', a!).replace('{y}', b!).replace('{x}', c!)
    : ELEVATION.replace('{z}', a!).replace('{x}', b!).replace('{y}', c!)
}

const CACHE_NAME = 'john-flyover-tiles-v1'
const MEMORY_LIMIT = 1500

const memory = new Map<string, ArrayBuffer>()
const inFlight = new Map<string, Promise<ArrayBuffer>>()

function remember(url: string, data: ArrayBuffer) {
  memory.delete(url)
  memory.set(url, data)
  if (memory.size > MEMORY_LIMIT) memory.delete(memory.keys().next().value!)
}

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(CACHE_NAME)
  } catch {
    return null
  }
}

async function fetchTile(url: string): Promise<ArrayBuffer> {
  const real = realTileUrl(url)
  const cache = await openCache()
  const stored = await cache?.match(real).catch(() => undefined)
  if (stored) return stored.arrayBuffer()
  const response = await fetch(real)
  if (!response.ok) throw new Error(`Tile ${response.status}`)
  // Keep a copy for next time without making this tile wait for it.
  void cache?.put(real, response.clone()).catch(() => {})
  return response.arrayBuffer()
}

/** One tile's bytes. Asking again while it is on its way shares the same request. */
export function loadTile(url: string): Promise<ArrayBuffer> {
  const hit = memory.get(url)
  if (hit) {
    remember(url, hit)
    return Promise.resolve(hit.slice(0))
  }
  let pending = inFlight.get(url)
  if (!pending) {
    pending = fetchTile(url)
      .then((data) => {
        remember(url, data)
        return data
      })
      .finally(() => inFlight.delete(url))
    inFlight.set(url, pending)
  }
  // Every caller gets its own copy: MapLibre hands the bytes on to a worker, which takes them over.
  return pending.then((data) => data.slice(0))
}

/** Test hook: forget what is in memory. */
export function clearTileMemory() {
  memory.clear()
  inFlight.clear()
}

export function tileMemorySize() {
  return memory.size
}
