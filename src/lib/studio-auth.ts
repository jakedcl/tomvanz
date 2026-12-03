import {projectId} from '@/lib/sanity/env'

const PROJECT_USERS_ME_API = '2021-06-07'
const EDITING_ROLE_NAMES = new Set(['administrator', 'editor'])

const RATE_LIMIT_MAX = 30
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000

/** Best-effort per serverless instance; buckets are not shared across invocations or regions. */
const rateLimitTimestamps = new Map<string, number[]>()

export type StudioAuthResult =
  | {ok: true; token: string; userId: string}
  | {ok: false; status: 401 | 403}

type ProjectRole = {name: string}
type ProjectUsersMe = {id: string; roles: ProjectRole[]}

function parseProjectUsersMe(body: unknown): ProjectUsersMe | null {
  if (!body || typeof body !== 'object') return null
  const record = body as Record<string, unknown>
  const id = record.id
  if (typeof id !== 'string' || !id) return null
  const rolesRaw = record.roles
  if (!Array.isArray(rolesRaw)) return null
  const roles: ProjectRole[] = []
  for (const item of rolesRaw) {
    if (!item || typeof item !== 'object') return null
    const name = (item as Record<string, unknown>).name
    if (typeof name !== 'string' || !name) return null
    roles.push({name})
  }
  return {id, roles}
}

function hasEditingRole(roles: ProjectRole[]): boolean {
  return roles.some((role) => EDITING_ROLE_NAMES.has(role.name))
}

/** Returns false when the user has exceeded the per-instance rate limit. */
export function consumeStudioRateLimit(userId: string): boolean {
  const now = Date.now()
  const cutoff = now - RATE_LIMIT_WINDOW_MS
  const recent = (rateLimitTimestamps.get(userId) ?? []).filter((t) => t > cutoff)
  if (recent.length >= RATE_LIMIT_MAX) {
    rateLimitTimestamps.set(userId, recent)
    return false
  }
  recent.push(now)
  rateLimitTimestamps.set(userId, recent)
  return true
}

/** Clears in-memory rate-limit state (for tests). */
export function resetStudioRateLimitForTests(): void {
  rateLimitTimestamps.clear()
}

/**
 * Requires a logged-in Sanity user who is a member of this project with an editing role
 * (administrator or editor). Viewers and other read-only roles are rejected.
 */
export async function requireStudioUser(authorization: string | null): Promise<StudioAuthResult> {
  const match = authorization?.match(/^Bearer\s+(.+)$/i)
  const token = match?.[1]?.trim()
  if (!token) return {ok: false, status: 401}

  try {
    const response = await fetch(`https://api.sanity.io/v${PROJECT_USERS_ME_API}/projects/${projectId}/users/me`, {
      headers: {Authorization: `Bearer ${token}`},
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return {ok: false, status: 401}

    const me = parseProjectUsersMe(await response.json())
    if (!me) return {ok: false, status: 401}
    if (!hasEditingRole(me.roles)) return {ok: false, status: 403}

    return {ok: true, token, userId: me.id}
  } catch {
    return {ok: false, status: 401}
  }
}