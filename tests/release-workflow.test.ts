import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (name: string) => readFileSync(`.github/workflows/${name}.yml`, 'utf8')
const ci = read('ci')
const beta = read('beta')
const release = read('release')
/** Paths that cannot change the app, from the `changes` job. */
const ciIgnored = [...ci.matchAll(/':\(exclude,glob\)(.+)'/g)].map((m) => m[1])

/** The YAML text of one top-level job, from its key to the next job key. */
function job(name: string) {
  const start = release.indexOf(`\n  ${name}:\n`, release.indexOf('\njobs:\n'))
  expect(start).toBeGreaterThan(0)
  const next = release.slice(start + 1).search(/\n  [a-z-]+:\n/)
  return next === -1 ? release.slice(start) : release.slice(start, start + 1 + next)
}

describe('CI', () => {
  it('runs for pull requests into development and the UI rework, and pushes to them', () => {
    expect(ci).toMatch(/pull_request:\s*\n\s*branches: \[development, feat\/ui-rework\]/)
    expect(ci).toMatch(/push:\s*\n\s*branches: \[development, feat\/ui-rework\]/)
  })

  it('keeps the check name the branch ruleset requires', () => {
    expect(ci).toMatch(/name: Build and test\n/)
  })

  it('skips the checks only when nothing but docs and housekeeping changed', () => {
    // A `paths-ignore` here would leave the required check pending forever.
    expect(ci).not.toMatch(/^\s*paths(-ignore)?:/m)
    expect(ci).toMatch(/if: \$\{\{ !cancelled\(\) && needs\.changes\.outputs\.app != 'false' \}\}/)
    // Workflows stay checked, since this file reads them.
    expect(ciIgnored).toEqual(['**/*.md', 'docs/**', 'LICENSE', '.gitignore', '.github/release.yml'])
  })

  it('always checks a release tag in full', () => {
    expect(ci).toMatch(/if: .*github\.event_name == 'push' && github\.ref_type == 'branch'/)
  })

  it('builds the Docker image on a pull request without pushing it', () => {
    const build = ci.slice(ci.indexOf('Build Docker image'))
    expect(build).toMatch(/if: \$\{\{ github\.event_name == 'pull_request' \}\}/)
    expect(build).toMatch(/push: false/)
  })
})

describe('beta image', () => {
  it('is not rebuilt for the changes CI skips', () => {
    const list = beta.slice(beta.indexOf('paths-ignore:'), beta.indexOf('workflow_dispatch:'))
    expect([...list.matchAll(/- '(.+)'/g)].map((m) => m[1])).toEqual(ciIgnored)
  })

  it('is rebuilt on pushes to one branch, never from a tag or a pull request', () => {
    expect(beta).toMatch(/push:\s*\n\s*branches: \[feat\/ui-rework\]/)
    expect(beta).toMatch(/github\.ref == 'refs\/heads\/feat\/ui-rework'/)
    expect(beta).not.toMatch(/pull_request|tags: \[/)
  })

  it('pushes only beta tags and never creates a release', () => {
    expect(beta).toMatch(/type=raw,value=beta\n\s*type=sha,prefix=beta-\n/)
    expect(beta).not.toMatch(/value=latest|gh release create/)
  })
})

describe('release', () => {
  it('starts from a version tag, not from a branch', () => {
    expect(release).toMatch(/push:\s*\n\s*tags: \['v\*'\]/)
    expect(release).not.toMatch(/branches:/)
  })

  it('only accepts tags on development history', () => {
    expect(job('verify')).toMatch(/git merge-base --is-ancestor HEAD origin\/development/)
  })

  it('tests the tag, pushes the image, then publishes the release', () => {
    expect(job('test')).toMatch(/uses: \.\/\.github\/workflows\/ci\.yml/)
    expect(job('image')).toMatch(/needs: \[verify, test\]/)
    expect(job('image')).not.toMatch(/gh release create/)
    expect(job('release')).toMatch(/needs: \[verify, image\]/)
    expect(job('release')).toMatch(/gh release create "\$RELEASE_TAG" --verify-tag/)
  })
})

describe('version', () => {
  it('stays at the placeholder in the source and is stamped into the image', () => {
    expect(JSON.parse(readFileSync('package.json', 'utf8')).version).toBe('0.0.0')
    const dockerfile = readFileSync('Dockerfile', 'utf8')
    const stamp = dockerfile.indexOf('ARG PB_VERSION=0.0.0')
    expect(stamp).toBeGreaterThan(0)
    expect(stamp).toBeLessThan(dockerfile.indexOf('RUN pnpm build'))
    expect(beta).toMatch(/build-args: PB_VERSION=/)
    expect(job('image')).toMatch(/build-args: PB_VERSION=/)
  })
})
