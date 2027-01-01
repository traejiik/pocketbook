import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ActionRow, RadioRow, SettingsCard, SettingsField, SwitchRow } from '@/components/settings/rows'

const on = () => {}

describe('the Settings cards and rows', () => {
  it('a switch is named by its label and described by the line under it', () => {
    const html = renderToStaticMarkup(h(SwitchRow, { id: 'rates', label: 'Update rates daily', sub: 'From the ECB', checked: true, onChange: on }))
    expect(html).toMatch(/<label[^>]*for="rates"/)
    expect(html).toContain('aria-describedby="rates-sub"')
    expect(html).toMatch(/id="rates-sub"[^>]*>From the ECB/)
  })

  it('a card behind a question cannot be used', () => {
    expect(renderToStaticMarkup(h(SettingsCard, { title: 'Rate', dim: true, children: 'x' }))).toMatch(/^<section[^>]* inert=""/)
    expect(renderToStaticMarkup(h(SettingsCard, { title: 'Rate', children: 'x' }))).not.toContain('inert')
  })

  it('a field ties its error to the input', () => {
    const html = renderToStaticMarkup(h(SettingsField, { id: 'code', label: 'Three letters', error: 'No such currency.' }))
    expect(html).toMatch(/<input[^>]*aria-invalid="true"/)
    expect(html).toMatch(/<input[^>]*aria-describedby="code-error"/)
    expect(html).toMatch(/id="code-error"[^>]*role="alert"/)
  })

  it('a choice is a real radio button', () => {
    const html = renderToStaticMarkup(h(RadioRow, { name: 'main', value: 'EUR', label: 'EUR', sub: 'Euro', checked: true, onChange: on }))
    expect(html).toMatch(/<input[^>]*type="radio"[^>]*name="main"/)
  })

  it('a button says what it acts on', () => {
    const html = renderToStaticMarkup(h(ActionRow, { id: 'stop', label: 'Stop tracking EUR', action: 'Remove', onPress: on, tone: 'danger' }))
    expect(html).toMatch(/<button[^>]*aria-labelledby="stop-label stop"/)
  })
})
