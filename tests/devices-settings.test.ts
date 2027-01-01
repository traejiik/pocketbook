import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { findUnique, findMany } = vi.hoisted(() => ({ findUnique: vi.fn(), findMany: vi.fn() }))
vi.mock('@/lib/prisma', () => ({ prisma: { apiToken: { findUnique, findMany } } }))
vi.mock('@/server-actions/api-tokens', () => ({ createApiToken: vi.fn(), revokeApiToken: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push() {} }),
  notFound: () => { throw new Error('404') },
  redirect: (to: string) => { throw new Error(`to ${to}`) },
}))

import { ConnectDevice } from '@/app/(app)/settings/ConnectDevice'
import DevicePage from '@/app/(app)/settings/devices/[id]/page'
import DevicesPage from '@/app/(app)/settings/devices/page'
import { devicePowers } from '@/lib/settings/devices'

const phone = {
  id: 'one', name: 'iPhone', prefix: 'pb_abc', scopes: ['transactions:create'],
  createdAt: new Date('2026-08-14T10:00:00Z'), lastUsedAt: null, revokedAt: null,
}
const open = async () => renderToStaticMarkup(await DevicePage({ params: Promise.resolve({ id: 'one' }) }))

beforeEach(() => vi.resetAllMocks())

it('says what a device can do in words', () => {
  expect(devicePowers(['categories:read', 'transactions:create'])).toBe('Logs payments, reads categories')
  expect(devicePowers(['categories:read'])).toBe('Reads categories')
})

describe('Devices', () => {
  it('lists each device, and never more of its token than it needs', async () => {
    findMany.mockResolvedValue([phone])
    const html = renderToStaticMarkup(await DevicesPage())
    expect(html).toContain('href="/settings/devices/one"')
    expect(html).toContain('Not used yet')
    expect(findMany.mock.calls[0][0].where).toEqual({ revokedAt: null })
    expect(findMany.mock.calls[0][0].select).not.toHaveProperty('tokenHash')
  })

  it('says so when there is none', async () => {
    findMany.mockResolvedValue([])
    expect(renderToStaticMarkup(await DevicesPage())).toContain('Nothing is connected yet.')
  })
})

describe('one device', () => {
  it('says what it can and cannot do', async () => {
    findUnique.mockResolvedValue(phone)
    expect(await open()).toMatch(/Can log transactions.*?Yes.*?Can read categories.*?No/)
    expect(findUnique.mock.calls[0][0].select).not.toHaveProperty('tokenHash')
  })

  it('an unknown one is a 404, and a disconnected one leads back', async () => {
    findUnique.mockResolvedValue(null)
    await expect(open()).rejects.toThrow('404')
    findUnique.mockResolvedValue({ ...phone, revokedAt: new Date() })
    await expect(open()).rejects.toThrow('to /settings/devices')
  })
})

it('a new device starts as a form, with no token on the page', () => {
  const html = renderToStaticMarkup(h(ConnectDevice))
  expect(html).toContain('Device name')
  expect(html).not.toMatch(/Token for|<code/)
})
