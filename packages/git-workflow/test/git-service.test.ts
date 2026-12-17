import { afterEach, describe, expect, test } from 'bun:test'
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  abortMerge, commit, createBranch, discard, fetchAll, mergeBranch, publish, pull, push, readDiff, readGraph,
  readSnapshot, stage, switchBranch, unstage,
} from '../src/git-service.ts'

const hasGit = Bun.which('git') !== null
const temporary: string[] = []

async function tempDir(prefix = 'dsh-git-workflow-test-'): Promise<string> {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix))
  temporary.push(directory)
  return directory
}

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

async function repository(): Promise<string> {
  const directory = await tempDir()
  git(directory, 'init', '-b', 'main')
  git(directory, 'config', 'user.email', 'test@example.com')
  git(directory, 'config', 'user.name', 'Git Workflow Test')
  await writeFile(path.join(directory, 'a.txt'), 'one\n')
  git(directory, 'add', '.')
  git(directory, 'commit', '-m', 'initial commit')
  return directory
}

afterEach(async () => {
  await Promise.all(temporary.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

describe.skipIf(!hasGit)('Git service', () => {
  test('reports a non-repository workspace without throwing', async () => {
    const directory = await tempDir()
    const snapshot = await readSnapshot('workspace-1', directory)
    expect(snapshot.state).toBe('not-repo')
    expect(snapshot.changes).toEqual([])
  })

  test('reads working tree state and performs stage, unstage, commit and branch operations', async () => {
    const directory = await repository()
    await writeFile(path.join(directory, 'a.txt'), 'changed\n')
    await writeFile(path.join(directory, 'new file.txt'), 'new\n')
    git(directory, 'add', 'a.txt')

    let snapshot = await readSnapshot('ws', directory)
    expect(snapshot.state).toBe('ok')
    expect(snapshot.head).toMatchObject({ branch: 'main', detached: false, unborn: false })
    expect(snapshot.changes.some(change => change.path === 'a.txt' && change.staged)).toBe(true)
    expect(snapshot.changes.some(change => change.path === 'new file.txt' && change.untracked)).toBe(true)

    const diff = await readDiff('ws', directory, { path: 'a.txt', mode: 'staged' })
    expect(diff.state).toBe('ok')
    expect(diff.additions).toBeGreaterThan(0)
    expect(diff.text).toContain('+changed')
    const untracked = await readDiff('ws', directory, { path: 'new file.txt', mode: 'untracked' })
    expect(untracked.state).toBe('ok')
    expect(untracked.additions).toBe(1)
    expect(untracked.text).toContain('+new')

    expect(await unstage(directory, { paths: ['a.txt'] })).toEqual({ ok: true })
    expect((await readSnapshot('ws', directory)).changes.find(change => change.path === 'a.txt')?.staged).toBe(false)
    expect(await stage(directory, { paths: ['a.txt', 'new file.txt'] })).toEqual({ ok: true })
    expect(await commit(directory, { message: 'add files' })).toEqual({ ok: true })
    snapshot = await readSnapshot('ws', directory)
    expect(snapshot.changes).toEqual([])
    expect(snapshot.head?.oid).not.toBeNull()

    expect(await createBranch(directory, { name: 'feature/test' })).toEqual({ ok: true })
    snapshot = await readSnapshot('ws', directory)
    expect(snapshot.head?.branch).toBe('feature/test')
    expect(await switchBranch(directory, { name: 'main' })).toEqual({ ok: true })
    expect((await readSnapshot('ws', directory)).head?.branch).toBe('main')
    expect((await createBranch(directory, { name: 'bad name' })).ok).toBe(false)
    expect((await switchBranch(directory, { name: 'missing' })).ok).toBe(false)
  })

  test('returns conflict state from merge and aborts it without history changes', async () => {
    const directory = await repository()
    git(directory, 'switch', '-c', 'side')
    await writeFile(path.join(directory, 'a.txt'), 'side\n')
    git(directory, 'commit', '-am', 'side')
    git(directory, 'switch', 'main')
    await writeFile(path.join(directory, 'a.txt'), 'main\n')
    git(directory, 'commit', '-am', 'main')

    const result = await mergeBranch(directory, { name: 'side' })
    expect(result.ok).toBe(false)
    expect(result.error?.code).toBe('conflict')
    const conflicted = await readSnapshot('ws', directory)
    expect(conflicted.merge.inProgress).toBe(true)
    expect(conflicted.changes.some(change => change.conflicted)).toBe(true)
    expect(await abortMerge(directory)).toEqual({ ok: true })
    const restored = await readSnapshot('ws', directory)
    expect(restored.merge.inProgress).toBe(false)
    expect(restored.changes.filter(change => change.conflicted)).toHaveLength(0)
  })

  test('discards tracked and untracked worktree changes, and reads graph pages', async () => {
    const directory = await repository()
    await writeFile(path.join(directory, 'a.txt'), 'modified\n')
    await writeFile(path.join(directory, 'delete me.txt'), 'untracked\n')
    const result = await discard(directory, { paths: ['a.txt', 'delete me.txt'] })
    expect(result).toEqual({ ok: true })
    expect(await readFile(path.join(directory, 'a.txt'), 'utf8')).toBe('one\n')
    expect((await readSnapshot('ws', directory)).changes).toEqual([])
    await expect(readFile(path.join(directory, 'delete me.txt'))).rejects.toThrow()

    const page = await readGraph('ws', directory, { limit: 1 })
    expect(page.state).toBe('ok')
    expect(page.commits).toHaveLength(1)
    expect(page.hasMore).toBe(false)
  })

  test('publishes, fetches, pulls and pushes a branch with a local bare remote', async () => {
    const remotePath = await tempDir('dsh-git-workflow-remote-')
    git(remotePath, 'init', '--bare')
    const directory = await repository()
    git(directory, 'remote', 'add', 'origin', remotePath)

    expect(await publish(directory, {})).toEqual({ ok: true })
    let snapshot = await readSnapshot('ws', directory)
    expect(snapshot.head?.upstream).toBe('origin/main')

    await writeFile(path.join(directory, 'a.txt'), 'again\n')
    git(directory, 'commit', '-am', 'second')
    expect(await push(directory)).toEqual({ ok: true })
    expect(await fetchAll(directory)).toEqual({ ok: true })
    expect(await pull(directory)).toEqual({ ok: true })
    snapshot = await readSnapshot('ws', directory)
    expect(snapshot.head?.ahead).toBe(0)
  })
})
