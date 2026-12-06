import {describe, expect, it} from 'vitest'

import {getStudioBearerToken} from './studio-token'

describe('getStudioBearerToken', () => {
  it('returns token from client config when set', async () => {
    const client = {
      config: () => ({token: 'config-token'}),
    }
    await expect(getStudioBearerToken(client)).resolves.toBe('config-token')
  })

  it('falls back to getAuth when config has no token', async () => {
    const client = {
      config: () => ({}),
      getAuth: async () => ({token: 'auth-token'}),
    }
    await expect(getStudioBearerToken(client)).resolves.toBe('auth-token')
  })

  it('returns undefined when neither source provides a token', async () => {
    const client = {
      config: () => ({}),
      getAuth: async () => ({withCredentials: true}),
    }
    await expect(getStudioBearerToken(client)).resolves.toBeUndefined()
  })
})