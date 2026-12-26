import { describe, expect, it } from 'vitest'
import { parseMoney } from '@/lib/money-parse'

describe('parseMoney', () => {
  it.each([
    ['3 490 Ft', 3490, 'HUF'],
    ['3 490 Ft', 3490, 'HUF'],
    ['1.234 Ft', 1234, 'HUF'],
    ['1,234 Ft', 1234, 'HUF'],
    ['HUF 12 000', 12000, 'HUF'],
    ['€12,50', 12.5, 'EUR'],
    ['1.234,56 €', 1234.56, 'EUR'],
    ['1,234.56 $', 1234.56, 'USD'],
    ['$4.99', 4.99, 'USD'],
    ['£0.80', 0.8, 'GBP'],
    ['1.234 €', 1234, 'EUR'],
    ['1.234.567 Ft', 1234567, 'HUF'],
    ['12,5 EUR', 12.5, 'EUR'],
    ['−4.99 $', 4.99, 'USD'],
    ['-3 490 Ft', 3490, 'HUF'],
    ['4.999 $', 4999, 'USD'],
    ['10.005', 10005, 'EUR'],
  ])('reads %j as %d %s', (input, amount, currency) => {
    expect(parseMoney(input, input === '10.005' ? 'EUR' : undefined)).toEqual({ amount, currency })
  })

  it('takes a number with the fallback currency', () => {
    expect(parseMoney(12.5, 'EUR')).toEqual({ amount: 12.5, currency: 'EUR' })
    expect(parseMoney(-3490, 'huf')).toEqual({ amount: 3490, currency: 'HUF' })
    expect(parseMoney(4.999, 'USD')).toEqual({ amount: 5, currency: 'USD' })
  })

  it('names a currency it cannot book', () => {
    expect(parseMoney('12 kr')).toEqual({ error: 'Unsupported currency KR' })
    expect(parseMoney('¥1200')).toEqual({ error: 'Unsupported currency ¥' })
    expect(parseMoney('12.500 KWD')).toEqual({ error: 'Unsupported currency KWD' })
    expect(parseMoney('0.5 BTC')).toEqual({ error: 'Unsupported currency BTC' })
    expect(parseMoney('12.00', 'KWD')).toEqual({ error: 'Unsupported currency KWD' })
  })

  it.each([
    ['40,00 RON', 40, 'RON'],
    ['40,00\u00a0RON', 40, 'RON'],
    ['RON 40.00', 40, 'RON'],
    ['40 lei', 40, 'RON'],
    ['1 234,50 zł', 1234.5, 'PLN'],
    ['249 Kč', 249, 'CZK'],
    ['CHF 12.00', 12, 'CHF'],
    ['CA$12.50', 12.5, 'CAD'],
    ['1.200 JP¥', 1200, 'JPY'],
  ])('reads %j as a payment to convert', (input, amount, foreign) => {
    expect(parseMoney(input)).toEqual({ amount, foreign })
  })

  it('takes a stated currency to convert, and still refuses a mismatch', () => {
    expect(parseMoney(40, 'ron')).toEqual({ amount: 40, foreign: 'RON' })
    expect(parseMoney('40,00', 'RON')).toEqual({ amount: 40, foreign: 'RON' })
    expect(parseMoney('40 lei', 'RON')).toEqual({ amount: 40, foreign: 'RON' })
    expect(parseMoney('40 RON', 'HUF')).toEqual({ error: 'Currency mismatch' })
  })

  it('needs a currency from the text or the fallback', () => {
    expect(parseMoney('12.00')).toEqual({ error: 'Missing currency' })
    expect(parseMoney(12)).toEqual({ error: 'Missing currency' })
  })

  it('refuses a symbol that disagrees with the stated currency', () => {
    expect(parseMoney('€5', 'HUF')).toEqual({ error: 'Currency mismatch' })
    expect(parseMoney('5 Ft', 'HUF')).toEqual({ amount: 5, currency: 'HUF' })
  })

  it.each(['abc', '0 Ft', '', 'Ft', '€', '0,00 €'])('refuses %j', (input) => {
    expect(parseMoney(input, input === '' ? 'HUF' : undefined)).toEqual({ error: 'Unreadable amount' })
  })

  it('refuses a number that is not a finite positive amount', () => {
    expect(parseMoney(Number.NaN, 'HUF')).toEqual({ error: 'Unreadable amount' })
    expect(parseMoney(0, 'HUF')).toEqual({ error: 'Unreadable amount' })
  })
})
