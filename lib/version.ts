import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The version stamped into the image at build time, as `v3.8.0`. A local checkout says `v0.0.0`. */
export function appVersion(): string {
  return `v${JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf-8')).version}`
}
