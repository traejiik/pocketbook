import { beforeEach, describe, expect, it, vi } from 'vitest'

const findFirst = vi.fn()
const findUnique = vi.fn()
const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findFirst }, appSettings: { findUnique } } }))
vi.mock('@/lib/logger', () => ({ logger: () => log }))

const { createOwner, testSetupCode } = await import('@/server-actions/setup')
const { resetRateLimits, RATE_LIMIT_CAPACITY } = await import('@/lib/api/rate-limit')

const code = 'c'.repeat(43)
const valid = {
  code, displayName: 'Tida', instanceName: 'Ledger', email: 'me@example.com', password: 'a long example password', confirmPassword: 'a long example password',
}
function form(change: Partial<typeof valid> = {}) {
  const data = new FormData()
  for (const [name, value] of Object.entries({ ...valid, ...change })) data.set(name, value)
  return data
}

beforeEach(() => {
  vi.resetAllMocks()
  resetRateLimits()
  findFirst.mockResolvedValue(null)
  findUnique.mockResolvedValue({ setupCodeHash: 'ab'.repeat(32), setupCodeExpiresAt: new Date(Date.now() + 60_000) })
})

describe('checking a setup code', () => {
  it('answers wrong, expired and configured', async () => {
    expect(await testSetupCode(code)).toEqual({ status: 'wrong' })
    findUnique.mockResolvedValue({ setupCodeHash: null, setupCodeExpiresAt: null })
    expect(await testSetupCode(code)).toEqual({ status: 'expired' })
    findFirst.mockResolvedValue({ id: 'u1' })
    expect(await testSetupCode(code)).toEqual({ status: 'configured' })
  })

  it('reports a failure without its details', async () => {
    findUnique.mockRejectedValue(new Error(`query failed near ${code}`))
    expect(await testSetupCode(code)).toEqual({ status: 'error', error: 'Could not check the code. Try again.' })
    expect(log.error).toHaveBeenCalledOnce()
  })
})

describe('creating the owner', () => {
  it.each([
    ['code', { code: 'short' }, 'Enter a valid setup code.'],
    ['displayName', { displayName: '  ' }, 'Enter your name.'],
    ['instanceName', { instanceName: '' }, 'Enter an instance name.'],
    ['email', { email: 'me@' }, 'Enter a valid email.'],
    ['password', { password: 'short', confirmPassword: 'short' }, 'Password must be at least 12 characters.'],
    ['confirmPassword', { confirmPassword: 'another password' }, 'The passwords don’t match.'],
  ])('names the field it refuses: %s', async (field, change, error) => {
    expect(await createOwner(form(change))).toMatchObject({ field, error })
  })

  it('says when the code has run out', async () => {
    expect(await createOwner(form())).toMatchObject({ field: 'code', expired: false })
    findUnique.mockResolvedValue({ setupCodeHash: 'ab'.repeat(32), setupCodeExpiresAt: new Date(Date.now() - 1) })
    expect(await createOwner(form())).toMatchObject({ field: 'code', expired: true })
  })
})

it('both share one limit, and nothing reaches the database past it', async () => {
  for (let i = 0; i < RATE_LIMIT_CAPACITY / 2; i++) {
    await testSetupCode(code)
    await createOwner(form({ email: 'me@' }))
  }
  findFirst.mockClear()
  findUnique.mockClear()
  const error = 'Too many tries. Wait a minute and try again.'
  expect(await testSetupCode(code)).toEqual({ status: 'error', error })
  expect(await createOwner(form())).toEqual({ error })
  expect(findFirst).not.toHaveBeenCalled()
  expect(findUnique).not.toHaveBeenCalled()
})

it('is not printed by the development server either', async () => {
  const { default: config } = await import('../next.config.mjs')
  expect(config.logging).toMatchObject({ serverFunctions: false })
})

it('never logs or answers with what was typed', async () => {
  const answers = [await testSetupCode(code), await createOwner(form())]
  findUnique.mockRejectedValue(new Error(`query failed near ${code} me@example.com`))
  answers.push(await testSetupCode(code), await createOwner(form()))
  const said = JSON.stringify([answers, ...Object.values(log).map((level) => level.mock.calls)])
  for (const typed of [code, valid.email, valid.password]) expect(said).not.toContain(typed)
})
