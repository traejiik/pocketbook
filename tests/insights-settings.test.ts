import { readFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

const ping = vi.hoisted(() => vi.fn())
vi.mock('@/lib/prisma', () => ({ prisma: { appSettings: { findUnique: async () => ({ ollamaUrl: 'http://ollama:11434', ollamaModel: 'mistral:7b', autoInsightsMonthly: true }) } } }))
vi.mock('@/lib/insights/ollama', () => ({ pingOllama: ping, listOllamaModels: async () => [] }))
vi.mock('@/server-actions/settings', () => ({ setAutoInsights: vi.fn(), setOllamaModel: vi.fn() }))

import InsightsSettingsPage from '@/app/(app)/settings/insights/page'
import { ModelPicker } from '@/app/(app)/settings/ModelPicker'
import { installedModels } from '@/lib/insights/installed-models'

it('shows the page and the model in use without waiting for Ollama', async () => {
  ping.mockReturnValue(new Promise(() => {}))
  const html = renderToStaticMarkup(await InsightsSettingsPage())
  expect(html).toContain('mistral:7b')
  expect(html).toContain('http://ollama:11434')
  expect(html).toContain('data-slot="skeleton"')
  expect(html).not.toContain('Connected')
})

it('never invents a list of models', async () => {
  ping.mockResolvedValue(false)
  expect(await installedModels('http://ollama:11434')).toBeNull()
  ping.mockResolvedValue(true)
  expect(await installedModels('http://ollama:11434')).toEqual([])
  expect(readFileSync('app/(app)/settings/insights/model/page.tsx', 'utf8')).toContain('Connect Ollama to see what is installed.')
})

it('keeps the model in use on the list when Ollama no longer has it', () => {
  const html = renderToStaticMarkup(h(ModelPicker, { inUse: 'mistral:7b', models: [{ name: 'qwen3.5:4b', size: 2_600_000_000 }] }))
  expect(html).toContain('In use, but not installed')
  expect(html.replaceAll('\u00a0', ' ')).toContain('2.6 GB')
  expect(html.match(/checked=""/g)).toHaveLength(1)
})
