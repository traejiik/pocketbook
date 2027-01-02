import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (file: string) => readFileSync(file, 'utf8')
const docs = [
  'README.md',
  'DEPLOY.md',
  ...readdirSync('docs', { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.md') && !file.startsWith('other/'))
    .map((file) => join('docs', file)),
]

/** The text without its code, where a `#` is no heading and a bracket is no link. */
const prose = (file: string) => read(file).replace(/^ *```[\s\S]*?^ *```/gm, '')

/** The anchor GitHub gives a heading. */
const slug = (heading: string) => heading
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .trim().toLowerCase()
  .replace(/[^\p{L}\p{N}\s_-]/gu, '')
  .replace(/\s/g, '-')

const anchors = (file: string) => [...prose(file).matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1]))

const links = (file: string) => {
  const text = prose(file).replace(/`[^`\n]*`/g, '')
  return [
    ...[...text.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]),
    ...[...text.matchAll(/(?:src|srcset|href)="([^"]+)"/g)].map((m) => m[1]),
  ].filter((link) => !/^(https?|mailto):/.test(link))
}

describe('the guides', () => {
  it.each(docs)('%s links only to files and headings that exist', (file) => {
    const broken = links(file).filter((link) => {
      const [path, anchor] = link.split('#')
      const target = path ? normalize(join(dirname(file), path)) : file
      return !existsSync(target) || (anchor !== undefined && !anchors(target).includes(anchor))
    })
    expect(broken).toEqual([])
  })

  it('keeps the README to one read', () => {
    expect(read('README.md').trimEnd().split('\n').length).toBeLessThanOrEqual(130)
  })

  it('uses every screenshot', () => {
    const shown = docs.flatMap((file) => links(file).map((link) => normalize(join(dirname(file), link))))
    const unused = readdirSync('docs/screenshots').filter((file) => file.endsWith('.png') && !shown.includes(join('docs/screenshots', file)))
    expect(unused).toEqual([])
  })

  it('is named right by the release notes, the workflows and the startup script', () => {
    for (const file of ['.github/workflows/release.yml', '.github/release.yml', 'entrypoint.sh', 'docker-compose.yml', '.env.example']) {
      const named = [...read(file).matchAll(/(?:docs\/[\w/-]+|\b[A-Z]+)\.md\b/g)].map((m) => m[0])
      expect(named.filter((path) => !existsSync(path)), file).toEqual([])
    }
    expect(read('.github/workflows/release.yml')).toContain('docs/guides/deploy.md')
  })

  it('explains every variable an owner can set', () => {
    const guide = read('docs/guides/configuration.md')
    const given = [
      ...['.env.example', 'docs/guides/stack.env.example'].flatMap((file) =>
        [...read(file).matchAll(/^(?:#\s*)?([A-Z][A-Z_]+)=/gm)].map((m) => m[1])),
      ...[...read('docker-compose.yml').matchAll(/\$\{(PB_[A-Z_]+)/g)].map((m) => m[1]),
    ]
    expect(given.length).toBeGreaterThan(15)
    expect([...new Set(given)].filter((name) => !guide.includes(`\`${name}\``))).toEqual([])
  })
})
