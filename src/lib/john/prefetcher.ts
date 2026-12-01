import {loadTile} from './tile-store'

/**
 * Fetches tile URLs into the browser's cache a few at a time, in the order they were added (nearest first),
 * and never twice. Dropping the queue (after a jump in the replay) stops the ones not yet started.
 */
export class Prefetcher {
  private readonly requested = new Set<string>()
  private queue: string[] = []
  private inflight = 0

  private done = 0
  private total = 0

  constructor(
    private readonly parallel = 8,
    private readonly onProgress?: (done: number, total: number) => void,
  ) {}

  enqueue(urls: string[]) {
    for (const url of urls) {
      if (this.requested.has(url)) continue
      this.requested.add(url)
      this.queue.push(url)
      this.total++
    }
    this.pump()
  }

  /** Forget what hasn't started; those can be asked for again later. */
  dropQueued() {
    for (const url of this.queue) this.requested.delete(url)
    this.total -= this.queue.length
    this.queue = []
    this.onProgress?.(this.done, this.total)
  }

  private pump() {
    while (this.inflight < this.parallel && this.queue.length > 0) {
      const url = this.queue.shift()!
      this.inflight++
      loadTile(url)
        .catch(() => {
          // A tile that doesn't come now is just fetched when the map needs it.
        })
        .finally(() => {
          this.inflight--
          this.done++
          this.onProgress?.(this.done, this.total)
          this.pump()
        })
    }
  }
}
