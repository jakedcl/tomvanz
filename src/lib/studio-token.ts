/** Minimal Studio client surface for reading a Bearer token for same-origin API routes. */
export type StudioTokenClient = {
  config: () => {token?: string}
  getAuth?: () => Promise<{token?: string; withCredentials?: boolean}>
}

/** Token from client config, or from `getAuth()` when Studio uses cookie-backed sessions. */
export async function getStudioBearerToken(client: StudioTokenClient): Promise<string | undefined> {
  const fromConfig = client.config().token
  if (fromConfig) return fromConfig

  if (typeof client.getAuth === 'function') {
    const auth = await client.getAuth()
    if (auth && typeof auth.token === 'string' && auth.token.length > 0) {
      return auth.token
    }
  }

  return undefined
}