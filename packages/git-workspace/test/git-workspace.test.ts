import { afterEach, describe, expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { cloneInto, validateParentDirectory } from '../src/git-clone.ts'
import { parseGitProgress } from '../src/git-progress.ts'
import { normalizeRepositoryUrl, validateDirectoryName } from '../src/repository-url.ts'

const hasGit = Bun.which('git') !== null
const temporary: string[] = []

async function temporaryDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dsh-git-workspace-test-'))
  temporary.push(directory)
  return directory
}

afterEach(async () => {
  await Promise.all(temporary.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

describe('repository URL parsing', () => {
  test('accepts HTTPS, SSH and SCP forms and suggests the repository name', () => {
    expect(normalizeRepositoryUrl('https://github.com/octocat/Hello-World/tree/main')).toEqual({
      ok: true,
      url: 'https://github.com/octocat/Hello-World',
      suggestedName: 'Hello-World',
    })
    expect(normalizeRepositoryUrl('git@github.com:octocat/Hello-World.git')).toEqual({
      ok: true,
      url: 'git@github.com:octocat/Hello-World.git',
      suggestedName: 'Hello-World',
    })
    expect(normalizeRepositoryUrl('ssh://git@gitlab.com/group/project.git')).toEqual({
      ok: true,
      url: 'ssh://gitlab.com/group/project.git',
      suggestedName: 'project',
    })
    expect(normalizeRepositoryUrl('https://gitlab.com/group/project/-/tree/main')).toEqual({
      ok: true,
      url: 'https://gitlab.com/group/project',
      suggestedName: 'project',
    })
  })

  test('rejects local files, credentials and unsupported protocols', () => {
    expect(normalizeRepositoryUrl('file:///tmp/repository')).toMatchObject({ ok: false })
    expect(normalizeRepositoryUrl('https://user:secret@github.com/octocat/Hello-World')).toMatchObject({ ok: false })
    expect(normalizeRepositoryUrl('ftp://github.com/octocat/Hello-World')).toMatchObject({ ok: false })
    expect(normalizeRepositoryUrl('https://example.com/owner/repo?tab=readme')).toMatchObject({ ok: false })
    expect(normalizeRepositoryUrl('not a repository')).toMatchObject({ ok: false })
  })

  test('validates folder names', () => {
    expect(validateDirectoryName('repo')).toBeUndefined()
    expect(validateDirectoryName('repo name')).toBeUndefined()
    expect(validateDirectoryName('../outside')).toBeString()
    expect(validateDirectoryName('')).toBeString()
    expect(validateDirectoryName('a/b')).toBeString()
    expect(validateDirectoryName('a.')).toBeString()
    expect(validateDirectoryName('x'.repeat(97))).toBeString()
  })
})

describe('local clone primitive', () => {
  test('maps Git progress phases to a monotonic overall percentage', () => {
    expect(parseGitProgress('Counting objects: 100% (3/3), done.')).toEqual({ phase: 'preparing', percent: 5 })
    expect(parseGitProgress('Receiving objects:  42% (30/71)')).toEqual({ phase: 'receiving', percent: 40 })
    expect(parseGitProgress('Resolving deltas:  20% (1/5)')).toEqual({ phase: 'resolving', percent: 90 })
    expect(parseGitProgress('\u001b[1GUpdating files: 100% (4/4)')).toEqual({ phase: 'updating', percent: 100 })
    expect(parseGitProgress('Receiving objects: 100%\rResolving deltas: 20%')).toEqual({ phase: 'resolving', percent: 90 })
    expect(parseGitProgress('fatal: repository not found')).toBeUndefined()
  })

  test('validates the selected parent directory', async () => {
    const base = await temporaryDirectory()
    const file = path.join(base, 'plain.txt')
    await writeFile(file, 'not a directory')
    expect(await validateParentDirectory('relative/path')).toBeDefined()
    expect(await validateParentDirectory(path.join(base, 'missing'))).toBeDefined()
    expect(await validateParentDirectory(file)).toBeDefined()
    expect(await validateParentDirectory(base)).toBeUndefined()
  })

  test('clones an empty local repository and refuses an existing target', async () => {
    if (!hasGit) return
    const base = await temporaryDirectory()
    const source = path.join(base, 'source.git')
    const parent = path.join(base, 'parent')
    execFileSync('git', ['init', '--bare', source], { stdio: 'ignore' })
    await temporaryDirectory()
    await writeFile(path.join(base, 'marker'), '')
    await import('node:fs/promises').then(fs => fs.mkdir(parent))
    const signal = new AbortController().signal
    const target = path.join(parent, 'copied')
    const result = await cloneInto(parent, target, source, { signal })
    expect(result).toEqual({ ok: true, path: target })
    expect(await readdir(path.join(target, '.git'))).toContain('HEAD')
    expect(await cloneInto(parent, target, source, { signal })).toMatchObject({ ok: false, error: { code: 'destination-exists' } })
  })

  test('fails cleanly without leaving staging directories', async () => {
    if (!hasGit) return
    const base = await temporaryDirectory()
    const parent = path.join(base, 'parent')
    await import('node:fs/promises').then(fs => fs.mkdir(parent))
    const result = await cloneInto(parent, path.join(parent, 'missing'), path.join(base, 'does-not-exist'), {
      signal: new AbortController().signal,
    })
    expect(result.ok).toBe(false)
    expect(await readdir(parent)).toEqual([])
  })
})
