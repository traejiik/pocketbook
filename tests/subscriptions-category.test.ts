import { describe, expect, it } from 'vitest'
import { resolveSubscriptions } from '@/lib/recurring/subscriptions'

const cat = (id: string, name: string, kind = 'EXPENSE') => ({ id, name, kind })

describe('which category holds subscriptions', () => {
  it.each(['sub', 'Subs', 'subscription', 'Subscriptions', ' SUBSCRIPTIONS '])('finds "%s" by name', (name) => {
    expect(resolveSubscriptions(null, [cat('a', 'Rent'), cat('b', name)])?.id).toBe('b')
  })

  it('takes the saved one first', () => {
    expect(resolveSubscriptions('a', [cat('a', 'Digital'), cat('b', 'Subscriptions')])?.id).toBe('a')
  })

  it('looks by name again when the saved one is gone or changed type', () => {
    expect(resolveSubscriptions('x', [cat('b', 'Subscriptions')])?.id).toBe('b')
    expect(resolveSubscriptions('a', [cat('a', 'Digital', 'INCOME'), cat('b', 'Subscriptions')])?.id).toBe('b')
  })

  it('never takes income, savings or a longer name', () => {
    expect(resolveSubscriptions(null, [
      cat('a', 'Subscriptions', 'SAVINGS'), cat('b', 'Old subscriptions'), cat('c', 'Subway'),
    ])).toBeNull()
  })

  it('with two matches, takes the one in use, then the first by name', () => {
    const both = [cat('b', 'Subscriptions'), cat('a', 'Subs')]
    expect(resolveSubscriptions(null, both, new Map([['b', 3]]))?.id).toBe('b')
    expect(resolveSubscriptions(null, both)?.id).toBe('a')
  })
})
