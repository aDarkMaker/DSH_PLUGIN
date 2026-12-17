import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { countDiffLines, addUnbornBranch, parseBranches, parseGraph, parseStatusV2 } from './git-parsers.ts'
import { describeRunFailure, runGit, type GitRunOptions, type GitRunResult } from './git-runner.ts'
import type {
  GitActionResult, GitBranchRequest, GitCommitRequest, GitDiff, GitDiffRequest, GitError, GitGraphPage,
  GitGraphRequest, GitPathsRequest, GitPublishRequest, GitSnapshot, GitStageRequest, GitState,
} from './types.ts'

const READ_TIMEOUT_MS = 15_000
const LOCAL_TIMEOUT_MS = 30_000
const NETWORK_TIMEOUT_MS = 120_000
const MAX_DIFF_BYTES = 1024 * 1024

interface ResolvedRepository {
  readonly state: 'ok' | 'error' | 'not-repo' | 'git-unavailable'
  readonly root?: string
  readonly error?: GitError
}

function errorOf(result: GitRunResult): GitError {
  return describeRunFailure(result)
}

function failed(state: GitState, error: GitError, workspaceId: string): GitSnapshot {
  return {
    state,
    error,
    workspaceId,
    changes: [],
    branches: [],
    remotes: [],
    merge: { inProgress: false },
    truncated: false,
    fetchedAt: Date.now(),
  }
}

async function resolveRepository(workspacePath: string, signal?: AbortSignal): Promise<ResolvedRepository> {
  const result = await runGit(['rev-parse', '--show-toplevel'], workspacePath, {
    signal, timeoutMs: READ_TIMEOUT_MS, readOnly: true,
  })
  if (result.spawnError !== undefined) {
    const error = errorOf(result)
    return { state: result.spawnError === 'ENOENT' ? 'git-unavailable' : 'error', error }
  }
  if (result.aborted || result.timedOut) return { state: 'error', error: errorOf(result) }
  if (result.code !== 0) {
    if (/not a git repository/i.test(result.stderr)) {
      return { state: 'not-repo', error: { code: 'not-repo', message: '当前工作区不是 Git 仓库' } }
    }
    return { state: 'error', error: errorOf(result) }
  }
  const root = result.stdout.trim()
  if (root === '') return { state: 'error', error: { code: 'command-failed', message: '无法确定 Git 仓库根目录' } }
  return { state: 'ok', root: path.resolve(root) }
}

function run(cwd: string, args: readonly string[], signal?: AbortSignal, timeoutMs = LOCAL_TIMEOUT_MS, readOnly = false): Promise<GitRunResult> {
  const options: GitRunOptions = { signal, timeoutMs, readOnly }
  return runGit(args, cwd, options)
}

export function isSafeRelativePath(value: string): boolean {
  if (value === '' || value.includes('\0') || value.startsWith('/') || value.startsWith('\\')) return false
  const normalized = path.posix.normalize(value.replaceAll('\\', '/'))
  return normalized !== '.' && normalized !== '..' && !normalized.startsWith('../') && !path.posix.isAbsolute(normalized)
}

function safePath(value: string): string | undefined {
  if (!isSafeRelativePath(value)) return undefined
  return path.posix.normalize(value.replaceAll('\\', '/'))
}

export async function readSnapshot(workspaceId: string, workspacePath: string, signal?: AbortSignal): Promise<GitSnapshot> {
  const repo = await resolveRepository(workspacePath, signal)
  if (repo.state !== 'ok' || repo.root === undefined) {
    return failed(repo.state === 'ok' ? 'error' : repo.state, repo.error ?? { code: 'error', message: 'Git 仓库不可用' }, workspaceId)
  }
  const root = repo.root
  const [statusRun, branchesRun, mergeRun, remotesRun] = await Promise.all([
    run(root, ['status', '--porcelain=v2', '--branch', '--untracked-files=all', '-z'], signal, READ_TIMEOUT_MS, true),
    run(root, [
      'for-each-ref',
      '--format=%(refname)%1f%(refname:short)%1f%(objectname)%1f%(objecttype)%1f%(HEAD)%1f%(upstream:short)%1f%(upstream:track,nobracket)%1f%(committerdate:iso-strict)%1f%(authorname)%1f%(subject)',
      'refs/heads', 'refs/remotes',
    ], signal, READ_TIMEOUT_MS, true),
    run(root, ['rev-parse', '--verify', '-q', 'MERGE_HEAD'], signal, READ_TIMEOUT_MS, true),
    run(root, ['remote'], signal, READ_TIMEOUT_MS, true),
  ])
  for (const result of [statusRun, branchesRun, remotesRun]) {
    if (result.spawnError !== undefined || result.aborted || result.timedOut || result.code !== 0) {
      return failed(result.spawnError === 'ENOENT' ? 'git-unavailable' : 'error', errorOf(result), workspaceId)
    }
  }
  const status = parseStatusV2(statusRun.stdout)
  const changes = status.changes.slice(0, 500)
  const branches = addUnbornBranch(parseBranches(branchesRun.stdout, status.head), status.head)
  const remotes = remotesRun.stdout.split('\n').map(line => line.trim()).filter(line => line !== '')
  return {
    state: 'ok',
    workspaceId,
    repository: { root, name: path.basename(root) },
    head: status.head,
    changes,
    branches,
    remotes,
    merge: { inProgress: mergeRun.code === 0 },
    truncated: statusRun.stdoutTruncated || branchesRun.stdoutTruncated || status.changes.length > changes.length,
    fetchedAt: Date.now(),
  }
}

export async function readGraph(
  workspaceId: string,
  workspacePath: string,
  request: GitGraphRequest,
  signal?: AbortSignal,
): Promise<GitGraphPage> {
  const repo = await resolveRepository(workspacePath, signal)
  if (repo.state !== 'ok' || repo.root === undefined) {
    return {
      state: repo.state === 'ok' ? 'error' : repo.state,
      ...(repo.error === undefined ? {} : { error: repo.error }),
      commits: [],
      hasMore: false,
    }
  }
  const skip = Number.isFinite(request.skip) ? Math.max(0, Math.floor(request.skip ?? 0)) : 0
  const limit = Number.isFinite(request.limit) ? Math.min(100, Math.max(1, Math.floor(request.limit ?? 80))) : 80
  const result = await run(repo.root, [
    'log', '--all', '--topo-order', '--parents', '--date=iso-strict',
    '--format=%H%x1f%P%x1f%an%x1f%ae%x1f%aI%x1f%s%x1f%D',
    `--max-count=${limit + 1}`, `--skip=${skip}`,
  ], signal, READ_TIMEOUT_MS, true)
  if (result.code !== 0) {
    if (/does not have any commits yet/i.test(result.stderr)) {
      return { state: 'ok', commits: [], hasMore: false }
    }
    return {
      state: result.spawnError === 'ENOENT' ? 'git-unavailable' : 'error',
      error: errorOf(result),
      commits: [],
      hasMore: false,
    }
  }
  const commits = parseGraph(result.stdout)
  return {
    state: 'ok',
    commits: commits.slice(0, limit),
    hasMore: commits.length > limit,
  }
}

function emptyDiff(state: 'empty' | 'binary' | 'error', error?: GitError): GitDiff {
  return {
    state,
    ...(error === undefined ? {} : { error }),
    text: '',
    additions: 0,
    deletions: 0,
    truncated: false,
  }
}

function errorDiff(error: GitError): GitDiff {
  return emptyDiff('error', error)
}

export async function readDiff(
  workspaceId: string,
  workspacePath: string,
  request: GitDiffRequest,
  signal?: AbortSignal,
): Promise<GitDiff> {
  void workspaceId
  const safe = safePath(request.path)
  if (safe === undefined) return errorDiff({ code: 'invalid-path', message: '无效的文件路径' })
  const repo = await resolveRepository(workspacePath, signal)
  if (repo.state !== 'ok' || repo.root === undefined) {
    return errorDiff(repo.error ?? { code: 'error', message: 'Git 仓库不可用' })
  }
  if (request.mode === 'untracked') {
    const absolute = path.resolve(repo.root, safe)
    if (absolute !== repo.root && !absolute.startsWith(`${repo.root}${path.sep}`)) {
      return errorDiff({ code: 'invalid-path', message: '无效的文件路径' })
    }
    try {
      const bytes = await readFile(absolute)
      if (bytes.subarray(0, 8000).includes(0)) return emptyDiff('binary')
      const limited = bytes.length > MAX_DIFF_BYTES
      const text = bytes.subarray(0, MAX_DIFF_BYTES).toString('utf8')
      const lines = text.split('\n')
      if (lines.at(-1) === '') lines.pop()
      if (lines.length === 0) return emptyDiff('empty')
      const body = lines.map(line => `+${line}`).join('\n')
      return {
        state: 'ok',
        text: `--- /dev/null\n+++ b/${safe}\n@@ -0,0 +1,${lines.length} @@\n${body}`,
        additions: lines.length,
        deletions: 0,
        truncated: limited,
      }
    } catch (error: unknown) {
      const code = (error as NodeJS.ErrnoException).code
      return errorDiff({
        code: code === 'ENOENT' ? 'not-found' : 'read-failed',
        message: code === 'ENOENT' ? '文件已不存在' : '无法读取该文件',
      })
    }
  }
  const args = [
    '--literal-pathspecs', 'diff', ...(request.mode === 'staged' ? ['--cached'] : []),
    '--no-color', '--no-ext-diff', '--unified=3', '--', safe,
  ]
  const result = await run(repo.root, args, signal, READ_TIMEOUT_MS, true)
  if (result.spawnError !== undefined || result.aborted || result.timedOut || result.code !== 0) {
    return errorDiff(errorOf(result))
  }
  if (result.stdout.trim() === '') return emptyDiff('empty')
  if (/^Binary files .* differ$/m.test(result.stdout) || result.stdout.includes('GIT binary patch')) {
    return emptyDiff('binary')
  }
  const counts = countDiffLines(result.stdout)
  return {
    state: 'ok',
    text: result.stdout,
    additions: counts.additions,
    deletions: counts.deletions,
    truncated: result.stdoutTruncated,
  }
}

function actionError(code: string, message: string): GitActionResult {
  return { ok: false, error: { code, message } }
}

function actionFailure(result: GitRunResult): GitActionResult {
  const error = errorOf(result)
  return { ok: false, error: { ...error, code: error.code === 'command-failed' && /merge conflict/i.test(result.stderr) ? 'conflict' : error.code } }
}

function actionSuccess(result: GitRunResult): GitActionResult {
  return result.code === 0 ? { ok: true } : actionFailure(result)
}

function validBranchName(value: string): boolean {
  return value !== '' && !value.startsWith('-') && !/\s/.test(value) && !value.includes('\0')
}

async function repositoryForAction(
  workspacePath: string,
  signal?: AbortSignal,
): Promise<{ ok: true; root: string } | { ok: false; result: GitActionResult }> {
  const repo = await resolveRepository(workspacePath, signal)
  if (repo.state === 'ok' && repo.root !== undefined) return { ok: true, root: repo.root }
  return { ok: false, result: actionError(repo.error?.code ?? 'error', repo.error?.message ?? 'Git 仓库不可用') }
}

async function checkBranchName(root: string, name: string, signal?: AbortSignal): Promise<GitActionResult | undefined> {
  if (!validBranchName(name)) return actionError('invalid-branch', '分支名无效')
  const check = await run(root, ['check-ref-format', '--branch', name], signal, READ_TIMEOUT_MS, true)
  if (check.code !== 0) {
    return actionError('invalid-branch', check.stderr.trim() === '' ? '分支名无效' : check.stderr.trim().slice(0, 300))
  }
  return undefined
}

export async function switchBranch(workspacePath: string, request: GitBranchRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  const invalid = await checkBranchName(repo.root, request.name, signal)
  if (invalid !== undefined) return invalid
  const exists = await run(repo.root, ['show-ref', '--verify', '--quiet', `refs/heads/${request.name}`], signal, READ_TIMEOUT_MS, true)
  if (exists.code !== 0) return actionError('branch-not-found', '本地分支不存在')
  return actionSuccess(await run(repo.root, ['switch', '--', request.name], signal))
}

export async function createBranch(workspacePath: string, request: GitBranchRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  const invalid = await checkBranchName(repo.root, request.name, signal)
  if (invalid !== undefined) return invalid
  return actionSuccess(await run(repo.root, ['switch', '-c', request.name], signal))
}

export async function mergeBranch(workspacePath: string, request: GitBranchRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  if (!validBranchName(request.name)) return actionError('invalid-branch', '分支名无效')
  const exists = await run(repo.root, ['show-ref', '--verify', '--quiet', `refs/heads/${request.name}`], signal, READ_TIMEOUT_MS, true)
  if (exists.code !== 0) return actionError('branch-not-found', '本地分支不存在')
  const result = await run(repo.root, ['merge', '--no-edit', `refs/heads/${request.name}`], signal)
  if (result.code === 0) return { ok: true }
  const status = await run(repo.root, ['status', '--porcelain=v2', '-z'], signal, READ_TIMEOUT_MS, true)
  if (status.code === 0 && parseStatusV2(status.stdout).changes.some(item => item.conflicted)) {
    return actionError('conflict', '合并产生冲突，请解决后暂存，或中止合并')
  }
  return actionFailure(result)
}

export async function abortMerge(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  return actionSuccess(await run(repo.root, ['merge', '--abort'], signal))
}

export async function stage(workspacePath: string, request: GitStageRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  if (request.all === true) return actionSuccess(await run(repo.root, ['add', '-A'], signal))
  const paths = (request.paths ?? []).map(safePath)
  if (paths.length === 0 || paths.some(value => value === undefined)) return actionError('invalid-path', '无效的文件路径')
  return actionSuccess(await run(repo.root, ['--literal-pathspecs', 'add', '--', ...paths as string[]], signal))
}

async function hasHead(root: string, signal?: AbortSignal): Promise<boolean> {
  const result = await run(root, ['rev-parse', '--verify', '--quiet', 'HEAD'], signal, READ_TIMEOUT_MS, true)
  return result.code === 0
}

export async function unstage(workspacePath: string, request: GitStageRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  const hasCommit = await hasHead(repo.root, signal)
  if (request.all === true) {
    if (hasCommit) return actionSuccess(await run(repo.root, ['restore', '--staged', '--', '.'], signal))
    return actionSuccess(await run(repo.root, ['rm', '-r', '--cached', '--ignore-unmatch', '--', '.'], signal))
  }
  const paths = (request.paths ?? []).map(safePath)
  if (paths.length === 0 || paths.some(value => value === undefined)) return actionError('invalid-path', '无效的文件路径')
  if (hasCommit) return actionSuccess(await run(repo.root, ['--literal-pathspecs', 'restore', '--staged', '--', ...paths as string[]], signal))
  return actionSuccess(await run(repo.root, ['--literal-pathspecs', 'rm', '-r', '--cached', '--ignore-unmatch', '--', ...paths as string[]], signal))
}

export async function discard(workspacePath: string, request: GitPathsRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  const paths = request.paths.map(safePath)
  if (paths.length === 0 || paths.some(value => value === undefined)) return actionError('invalid-path', '无效的文件路径')
  const status = await run(repo.root, ['status', '--porcelain=v2', '--untracked-files=all', '-z'], signal, READ_TIMEOUT_MS, true)
  if (status.code !== 0) return actionFailure(status)
  const changes = parseStatusV2(status.stdout).changes
  const selected = (paths as string[]).map(value => changes.find(item => item.path === value))
  if (selected.some(item => item === undefined)) return actionError('not-found', '部分文件已没有更改')
  if (selected.some(item => item?.conflicted === true)) return actionError('conflict', '冲突文件请先暂存解决，或中止合并')
  const untracked = selected.filter(item => item?.untracked === true).map(item => item?.path as string)
  const tracked = selected.filter(item => item !== undefined && item?.untracked !== true).map(item => item?.path as string)
  if (untracked.length > 0) {
    const result = await run(repo.root, ['--literal-pathspecs', 'clean', '-f', '-d', '--', ...untracked], signal)
    if (result.code !== 0) return actionFailure(result)
  }
  if (tracked.length > 0) {
    const result = await run(repo.root, ['--literal-pathspecs', 'restore', '--worktree', '--', ...tracked], signal)
    if (result.code !== 0) return actionFailure(result)
  }
  return { ok: true }
}

export async function commit(workspacePath: string, request: GitCommitRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  const message = request.message.trim()
  if (message === '') return actionError('empty-message', '提交信息不能为空')
  const status = await run(repo.root, ['status', '--porcelain=v2', '-z'], signal, READ_TIMEOUT_MS, true)
  if (status.code !== 0) return actionFailure(status)
  const changes = parseStatusV2(status.stdout).changes
  if (!changes.some(item => item.staged && !item.conflicted)) return actionError('nothing-to-commit', '没有已暂存的更改')
  if (changes.some(item => item.conflicted)) return actionError('conflict', '请先解决冲突')
  return actionSuccess(await run(repo.root, ['commit', '-m', message], signal))
}

export async function fetchAll(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  return actionSuccess(await run(repo.root, ['fetch', '--all'], signal, NETWORK_TIMEOUT_MS))
}

export async function pull(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  return actionSuccess(await run(repo.root, ['pull', '--ff-only'], signal, NETWORK_TIMEOUT_MS))
}

export async function push(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  return actionSuccess(await run(repo.root, ['push'], signal, NETWORK_TIMEOUT_MS))
}

export async function publish(workspacePath: string, request: GitPublishRequest, signal?: AbortSignal): Promise<GitActionResult> {
  const repo = await repositoryForAction(workspacePath, signal)
  if (!repo.ok) return repo.result
  const branch = await run(repo.root, ['symbolic-ref', '--short', '-q', 'HEAD'], signal, READ_TIMEOUT_MS, true)
  if (branch.code !== 0 || branch.stdout.trim() === '') return actionError('detached-head', '游离 HEAD 不能发布分支')
  const name = branch.stdout.trim()
  const remotes = await run(repo.root, ['remote'], signal, READ_TIMEOUT_MS, true)
  if (remotes.code !== 0) return actionFailure(remotes)
  const names = remotes.stdout.split('\n').map(value => value.trim()).filter(value => value !== '')
  const remote = request.remote?.trim() || (names.includes('origin') ? 'origin' : names[0] ?? '')
  if (remote === '' || !names.includes(remote)) return actionError('no-remote', '没有可用的 Git 远程')
  return actionSuccess(await run(repo.root, ['push', '--set-upstream', remote, name], signal, NETWORK_TIMEOUT_MS))
}
