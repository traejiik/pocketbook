import { listOllamaModels, pingOllama } from './ollama'

/** What Ollama has, or null when it does not answer. */
export async function installedModels(url: string) {
  const [connected, models] = await Promise.all([pingOllama(url), listOllamaModels(url)])
  return connected ? models : null
}
