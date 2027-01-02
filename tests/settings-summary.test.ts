import { describe, expect, it } from 'vitest'
import { NOTES_PER_MONTH } from '@/lib/checkpoints'
import { dataLine, devicesLine, insightsLine, moneyLine, notificationsLine } from '@/lib/settings/summary'
import { DEFAULT_NOTIFICATION_EVENTS } from '@/lib/notifications/types'

const at = '2027-01-01T02:30:00.000Z'
const four = { ...DEFAULT_NOTIFICATION_EVENTS, backupCompleted: false, recurringActivity: false }

describe('the line under each Settings section', () => {
  it('Money', () => {
    expect(moneyLine({ anchor: 'HUF', fxAutoSync: false, lastSync: at })).toEqual({ text: 'HUF • rate updates off' })
    expect(moneyLine({ anchor: 'HUF', fxAutoSync: true, lastSync: at })).toEqual({ text: 'HUF • rates updated', at })
    expect(moneyLine({ anchor: 'EUR', fxAutoSync: true, lastSync: null })).toEqual({ text: 'EUR' })
  })
  it('Insights', () => {
    expect(NOTES_PER_MONTH.map((n) => insightsLine(n).text)).toEqual(['No check-ins', '1 check-in a month', '3 check-ins a month', '4 check-ins a month'])
  })
  it('Notifications', () => {
    expect(notificationsLine({ enabled: true, events: four }).text).toBe('Discord • 4 of 6 messages')
    expect(notificationsLine({ enabled: false, events: four }).text).toBe('Off')
  })
  it('Devices', () => {
    expect(devicesLine([]).text).toBe('No devices connected')
    expect(devicesLine(['iPhone']).text).toBe('iPhone')
    expect(devicesLine(['iPhone', 'iPad', 'Watch']).text).toBe('iPhone and 2 more')
  })
  it('Data', () => {
    expect(dataLine(null).text).toBe('No backup yet')
    expect(dataLine({ version: 1, status: 'failed', successfulAt: at }).text).toBe('Last backup failed')
    expect(dataLine({ version: 1, status: 'invalid' }).text).toBe('Last backup failed')
    expect(dataLine({ version: 1, status: 'success', successfulAt: at })).toEqual({ text: 'Backed up', at, time: true })
    expect(dataLine({ version: 1, status: 'running', successfulAt: at })).toEqual({ text: 'Backed up', at, time: true })
    expect(dataLine({ version: 1, status: 'running' }).text).toBe('Backing up now')
  })
})
