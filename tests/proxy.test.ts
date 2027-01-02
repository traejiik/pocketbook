import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

// No session: `auth(handler)` hands the handler a request with no `auth`.
vi.mock('@/lib/auth', () => ({
  auth: (handler: (req: NextRequest & { auth: null }, event: unknown) => Response) =>
    (req: NextRequest, event: unknown) => handler(Object.assign(req, { auth: null }), event),
}))

const { default: proxy } = await import('@/proxy')

function visit(path: string) {
  return proxy(new NextRequest(`http://local${path}`, { method: 'POST' }), {} as never) as Response
}

describe('proxy', () => {
  it('lets /api/v1 through without a session, for the route to check its token', () => {
    const res = visit('/api/v1/transactions')
    expect(res.status).toBe(200)
    expect(res.headers.get('x-middleware-next')).toBe('1')
  })

  it('lets the scheduler reach every job route, each of which checks the internal token', () => {
    for (const path of ['/api/bell/cleanup', '/api/fx/sync', '/api/insights/monthly', '/api/recurring/sync']) expect(visit(path).status).toBe(200)
  })

  it('still refuses other API routes without a session', () => {
    expect(visit('/api/insights/stream').status).toBe(401)
    expect(visit('/api/v1').status).toBe(401)
  })

  it('still sends pages to sign-in', () => {
    const res = visit('/transactions')
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('http://local/login')
  })
})
