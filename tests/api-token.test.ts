import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const findUnique = vi.fn()
const update = vi.fn()
const create = vi.fn()
const updateMany = vi.fn()
const authMock = vi.fn()

vi.mock('@/lib/auth', () => ({ auth: authMock }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { apiToken: { findUnique, update, create, updateMany } } }))

const { generateApiToken, hashApiToken, requireApiToken } = await import('@/lib/api/token')
const { resetRateLimits, takeToken, RATE_LIMIT_CAPACITY } = await import('@/lib/api/rate-limit')
const { redactValue } = await import('@/lib/logger')

function request(headers: Record<string, string> = {}, url = 'http://local/api/v1/transactions') {
  return new Request(url, { method: 'POST', headers })
}

const minted = generateApiToken()
const bearer = { authorization: `Bearer ${minted.token}` }

beforeEach(() => {
  vi.clearAllMocks()
  resetRateLimits()
  update.mockResolvedValue({})
  findUnique.mockResolvedValue({ id: 'tok-1', scopes: ['transactions:create'], revokedAt: null })
})

describe('generateApiToken', () => {
  it('mints pb_ + 43 base62 characters, an 11-character prefix and its SHA-256', () => {
    expect(minted.token).toMatch(/^pb_[0-9A-Za-z]{43}$/)
    expect(minted.prefix).toBe(minted.token.slice(0, 11))
    expect(minted.tokenHash).toBe(hashApiToken(minted.token))
    expect(minted.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(generateApiToken().token).not.toBe(minted.token)
  })

  it('is redacted wherever it appears in a log value', () => {
    expect(redactValue(`sent ${minted.token} twice`)).toBe('sent pb_[redacted] twice')
  })
})

describe('requireApiToken', () => {
  it('accepts a known token with the scope, looking it up by hash', async () => {
    expect(await requireApiToken(request(bearer), 'transactions:create')).toEqual({ tokenId: 'tok-1' })
    expect(findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: minted.tokenHash } }))
    expect(update).toHaveBeenCalledWith({ where: { id: 'tok-1' }, data: { lastUsedAt: expect.any(Date) } })
  })

  it('refuses a missing, unknown or revoked token with 401', async () => {
    const missing = await requireApiToken(request(), 'transactions:create')
    expect((missing as Response).status).toBe(401)

    findUnique.mockResolvedValueOnce(null)
    expect(((await requireApiToken(request(bearer), 'transactions:create')) as Response).status).toBe(401)

    findUnique.mockResolvedValueOnce({ id: 'tok-1', scopes: ['transactions:create'], revokedAt: new Date() })
    expect(((await requireApiToken(request(bearer), 'transactions:create')) as Response).status).toBe(401)
  })

  it('rejects non-Bearer credentials', async () => {
    const query = await requireApiToken(request({}, `http://local/api/v1/transactions?token=${minted.token}`), 'transactions:create')
    expect((query as Response).status).toBe(401)
    const scheme = await requireApiToken(request({ authorization: `Token ${minted.token}` }), 'transactions:create')
    expect((scheme as Response).status).toBe(401)
    const short = await requireApiToken(request({ authorization: 'Bearer pb_short' }), 'transactions:create')
    expect((short as Response).status).toBe(401)
    expect(findUnique).not.toHaveBeenCalled()
  })

  it('answers 403 when the token lacks the scope', async () => {
    const result = await requireApiToken(request(bearer), 'categories:read')
    expect((result as Response).status).toBe(403)
    expect(await (result as Response).json()).toEqual({ error: 'Token lacks categories:read' })
  })

  it('answers 429 once the token has spent its minute', async () => {
    for (let i = 0; i < RATE_LIMIT_CAPACITY; i++) {
      expect(await requireApiToken(request(bearer), 'transactions:create')).toEqual({ tokenId: 'tok-1' })
    }
    expect(((await requireApiToken(request(bearer), 'transactions:create')) as Response).status).toBe(429)
  })
})

describe('takeToken', () => {
  it('allows 60 a minute and refills over time', () => {
    const start = 1_000_000
    for (let i = 0; i < 60; i++) expect(takeToken('t', start)).toBe(true)
    expect(takeToken('t', start)).toBe(false)
    expect(takeToken('t', start + 1_000)).toBe(true)
    expect(takeToken('t', start + 1_000)).toBe(false)
    expect(takeToken('other', start)).toBe(true)
  })
})

describe('token actions', () => {
  beforeEach(() => {
    vi.resetModules()
    authMock.mockResolvedValue({ user: { id: 'owner' } })
    create.mockResolvedValue({ id: 'tok-9' })
  })

  it('stores only the hash and returns the token once', async () => {
    const { createApiToken } = await import('@/server-actions/api-tokens')
    const result = await createApiToken({ name: 'iPhone Shortcuts', scopes: ['transactions:create', 'categories:read'] })
    if (!('ok' in result)) throw new Error(result.error)
    const { data } = create.mock.calls[0][0]
    expect(data.tokenHash).toBe(hashApiToken(result.token))
    expect(JSON.stringify(data)).not.toContain(result.token)
    expect(data).toMatchObject({ name: 'iPhone Shortcuts', prefix: result.prefix, scopes: ['transactions:create', 'categories:read'] })
  })

  it('needs a name and at least one scope', async () => {
    const { createApiToken } = await import('@/server-actions/api-tokens')
    expect(await createApiToken({ name: ' ', scopes: ['categories:read'] })).toEqual({ error: 'Give the token a name.' })
    expect(await createApiToken({ name: 'Phone', scopes: [] })).toEqual({ error: 'Pick at least one permission.' })
    expect(create).not.toHaveBeenCalled()
  })

  it('revokes once', async () => {
    const { revokeApiToken } = await import('@/server-actions/api-tokens')
    updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 })
    expect(await revokeApiToken('tok-9')).toEqual({ ok: true })
    expect(updateMany).toHaveBeenCalledWith({ where: { id: 'tok-9', revokedAt: null }, data: { revokedAt: expect.any(Date) } })
    expect(await revokeApiToken('tok-9')).toEqual({ error: 'That token is already revoked or gone.' })
  })
})

describe('token auth stays inside /api/v1', () => {
  it('is imported only by the v1 routes and the token actions', () => {
    const root = join(__dirname, '..')
    const files = ['app', 'components', 'lib', 'server-actions'].flatMap((dir) =>
      readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })
        .filter((file) => /\.tsx?$/.test(file))
        .map((file) => `${dir}/${file}`))
    const importers = files.filter((file) => readFileSync(join(root, file), 'utf8').includes("@/lib/api/token'"))
    const outside = importers.filter((file: string) => !file.startsWith('app/api/v1/') && file !== 'server-actions/api-tokens.ts')
    expect(importers).toContain('server-actions/api-tokens.ts')
    expect(outside).toEqual([])
  })
})
