import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'

import {apiVersion, projectId} from '@/lib/sanity/env'
import {consumeStudioRateLimit, requireStudioUser, resetStudioRateLimitForTests} from './studio-auth'

const USERS_ME_URL = `https://${projectId}.api.sanity.io/v${apiVersion}/users/me`

function mockUsersMe(status: number, body?: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url !== USERS_ME_URL) throw new Error(`unexpected fetch: ${url}`)
      return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
      }
    }),
  )
}

describe('requireStudioUser', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    resetStudioRateLimitForTests()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    resetStudioRateLimitForTests()
  })

  it('rejects missing authorization', async () => {
    const result = await requireStudioUser(null)
    expect(result).toEqual({ok: false, status: 401})
  })

  it('rejects invalid token', async () => {
    mockUsersMe(401)
    const result = await requireStudioUser('Bearer bad-token')
    expect(result).toEqual({ok: false, status: 401})
  })

  it('rejects viewer role', async () => {
    mockUsersMe(200, {
      id: 'pViewer',
      name: 'Viewer',
      email: 'v@example.com',
      roles: [{name: 'viewer', title: 'Viewer'}],
    })
    const result = await requireStudioUser('Bearer viewer-token')
    expect(result).toEqual({ok: false, status: 403})
  })

  it('accepts editor role', async () => {
    mockUsersMe(200, {
      id: 'pEditor',
      name: 'Editor',
      email: 'e@example.com',
      roles: [{name: 'editor', title: 'Editor'}],
    })
    const result = await requireStudioUser('Bearer editor-token')
    expect(result).toEqual({ok: true, token: 'editor-token', userId: 'pEditor'})
  })

  it('accepts administrator role', async () => {
    mockUsersMe(200, {
      id: 'pAdmin',
      name: 'Admin',
      email: 'a@example.com',
      roles: [{name: 'administrator', title: 'Administrator'}],
    })
    const result = await requireStudioUser('Bearer admin-token')
    expect(result).toEqual({ok: true, token: 'admin-token', userId: 'pAdmin'})
  })

  it('accepts the deprecated role string when roles is missing', async () => {
    mockUsersMe(200, {
      id: 'pLegacy',
      role: 'editor',
    })
    const result = await requireStudioUser('Bearer legacy-token')
    expect(result).toEqual({ok: true, token: 'legacy-token', userId: 'pLegacy'})
  })

  it('fails closed on malformed response', async () => {
    mockUsersMe(200, {id: 'pX', roles: 'not-an-array'})
    const result = await requireStudioUser('Bearer token')
    expect(result).toEqual({ok: false, status: 401})
  })
})

describe('consumeStudioRateLimit', () => {
  beforeEach(() => resetStudioRateLimitForTests())
  afterEach(() => resetStudioRateLimitForTests())

  it('allows up to 30 requests then rejects', () => {
    const userId = 'pRate'
    for (let i = 0; i < 30; i++) {
      expect(consumeStudioRateLimit(userId)).toBe(true)
    }
    expect(consumeStudioRateLimit(userId)).toBe(false)
  })
})