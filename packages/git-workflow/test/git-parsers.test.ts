import { describe, expect, test } from 'bun:test'
import { addUnbornBranch, countDiffLines, parseBranches, parseGraph, parseStatusV2 } from '../src/git-parsers.ts'

describe('Git snapshot parsers', () => {
  test('parses branch headers and staged, unstaged, renamed, untracked and conflicted files', () => {
    const output = [
      '# branch.oid 1111111111111111111111111111111111111111',
      '# branch.head main',
      '# branch.upstream origin/main',
      '# branch.ab +2 -1',
      '1 .M N... 100644 100644 100644 aaaaaaa bbbbbbb src/a file.txt',
      '1 M. N... 100644 100644 100644 aaaaaaa bbbbbbb staged.txt',
      '2 R. N... 100644 100644 100644 aaaaaaa bbbbbbb R100 new name.txt',
      'old name.txt',
      '? untracked file.txt',
      'u UU N... 100644 100644 100644 100644 aaaaaaa bbbbbbb ccccccc conflict.txt',
      '',
    ].join('\0')
    const parsed = parseStatusV2(output)
    expect(parsed.head).toEqual({
      branch: 'main', detached: false, unborn: false,
      oid: '1111111111111111111111111111111111111111',
      upstream: 'origin/main', ahead: 2, behind: 1,
    })
    expect(parsed.changes).toHaveLength(5)
    expect(parsed.changes[0]).toMatchObject({
      path: 'src/a file.txt', indexStatus: '.', worktreeStatus: 'M', staged: false, unstaged: true, kind: 'modified',
    })
    expect(parsed.changes[1]).toMatchObject({ path: 'staged.txt', staged: true, unstaged: false })
    expect(parsed.changes[2]).toMatchObject({
      path: 'new name.txt', originalPath: 'old name.txt', staged: true, kind: 'renamed',
    })
    expect(parsed.changes[3]).toMatchObject({ path: 'untracked file.txt', untracked: true, kind: 'untracked' })
    expect(parsed.changes[4]).toMatchObject({ path: 'conflict.txt', conflicted: true, kind: 'conflict' })
  })

  test('recognizes an unborn branch and a detached HEAD', () => {
    const unborn = parseStatusV2('# branch.oid (initial)\0# branch.head main\0')
    expect(unborn.head).toMatchObject({ unborn: true, detached: false, branch: 'main', oid: null })
    expect(addUnbornBranch([], unborn.head)[0]).toMatchObject({ name: 'main', current: true })
    const detached = parseStatusV2('# branch.oid deadbeef\0# branch.head (detached)\0')
    expect(detached.head).toMatchObject({ detached: true, branch: null, oid: 'deadbeef' })
  })

  test('parses local and remote branches with tracking and upstream totals', () => {
    const fields = [
      'refs/heads/main', 'main', 'abcdef123456', 'commit', '*', 'origin/main', 'ahead 2, behind 1',
      '2026-12-17T10:00:00+08:00', 'Alice', 'main work',
    ].join('\x1f')
    const remote = [
      'refs/remotes/origin/main', 'origin/main', 'abcdef123456', 'commit', '', '', '',
      '2026-12-16T10:00:00+08:00', 'Alice', 'remote work',
    ].join('\x1f')
    const branches = parseBranches(`${fields}\n${remote}\n`, {
      branch: 'main', detached: false, unborn: false, oid: null, upstream: 'origin/main', ahead: 3, behind: 0,
    })
    expect(branches[0]).toMatchObject({
      name: 'main', current: true, remote: false, upstream: 'origin/main', ahead: 3, behind: 0,
    })
    expect(branches[1]).toMatchObject({ name: 'origin/main', remote: true, current: false })
  })

  test('parses graph commits, decorations and diff counts', () => {
    const line = [
      'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb cccccccccccccccccccccccccccccccccccccccc',
      'Alice', 'alice@example.com', '2026-12-17T10:00:00+08:00', 'Merge side', 'HEAD -> main, side, tag: v1',
    ].join('\x1f')
    const commits = parseGraph(`${line}\n`)
    expect(commits[0]).toMatchObject({
      shortHash: 'aaaaaaa', subject: 'Merge side',
      decorations: ['HEAD -> main', 'side', 'tag: v1'],
    })
    expect(commits[0]?.parents).toHaveLength(2)
    expect(countDiffLines('--- a\n+++ b\n-old\n+new\n+more\n same')).toEqual({ additions: 2, deletions: 1 })
  })
})
