import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { access, constants, lstat, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { parseGitProgress, type ParsedCloneProgress } from './git-progress.ts'
import type { CloneErrorCode, CloneFromUrlError, CloneFromUrlResult } from './types.ts'

const MAX_STDERR = 16_384
const STDERR_SUMMARY_LIMIT = 600

interface Failure {
  readonly ok: false
  readonly error: CloneFromUrlError
}

interface ProcessResult {
  readonly kind: 'closed' | 'spawn-error'
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
  readonly stderr: string
  readonly aborted: boolean
  readonly errorCode?: string
}

export async function cloneInto(parentDirectory: string, targetDirectory: string, url: string, options: {
  readonly signal: AbortSignal
  readonly manageLifecycle?: boolean
  readonly onProgress?: (progress: ParsedCloneProgress) => void
}): Promise<CloneFromUrlResult> {
  const parent = path.resolve(parentDirectory)
  const target = path.resolve(parent, path.basename(targetDirectory))
  if (path.dirname(target) !== parent) return failure('invalid-name', 'The folder name must name a directory beside the selected parent.')
  if (await pathExists(target)) return failure('destination-exists', 'A folder with that name already exists at the selected location.')

  const staging = path.join(parent, `.dsh-git-import-${randomUUID()}`)
  try {
    const result = await runGit(['clone', '--progress', '--', url, staging], parent, options.signal, options.onProgress)
    if (result.aborted) return failure('cancelled', 'The clone was cancelled.')
    if (result.kind === 'spawn-error') {
      const missing = result.errorCode === 'ENOENT'
      return failure(missing ? 'git-unavailable' : 'clone-failed', missing ? 'Git is not installed or is not on PATH.' : 'Git could not be started.')
    }
    if (result.code !== 0) {
      const classified = classifyFailure(result.stderr)
      return failure(classified.code, classified.message)
    }
    if (options.signal.aborted) return failure('cancelled', 'The clone was cancelled.')
    if (await pathExists(target)) return failure('destination-exists', 'A folder with that name already exists at the selected location.')
    try {
      await rename(staging, target)
    } catch (error) {
      const code = errorCodeOf(error)
      return failure(code === 'EEXIST' || code === 'ENOTEMPTY' || code === 'EPERM' ? 'destination-exists' : 'clone-failed', code === 'EEXIST' || code === 'ENOTEMPTY' || code === 'EPERM' ? 'A folder with that name already exists at the selected location.' : 'The cloned repository could not be moved into place.')
    }
    return { ok: true, path: target }
  } finally {
    await removeQuietly(staging)
  }
}

export async function validateParentDirectory(parentDirectory: string): Promise<Failure | undefined> {
  if (!path.isAbsolute(parentDirectory)) return failure('invalid-parent', 'Choose an absolute folder path.')
  try {
    const parentStat = await stat(parentDirectory)
    if (!parentStat.isDirectory()) return failure('invalid-parent', 'The selected location is not a directory.')
    await access(parentDirectory, constants.W_OK)
    return undefined
  } catch {
    return failure('invalid-parent', 'The selected location does not exist or is not writable.')
  }
}

function failure(code: CloneErrorCode, message: string): Failure {
  return { ok: false, error: { code, message } }
}

async function pathExists(candidate: string): Promise<boolean> {
  try {
    await lstat(candidate)
    return true
  } catch (error) {
    return errorCodeOf(error) !== 'ENOENT'
  }
}

async function removeQuietly(directory: string): Promise<void> {
  try {
    await rm(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
  } catch {
    // A leftover staging directory is hidden and uniquely named; it must not mask the clone result.
  }
}

function errorCodeOf(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
    ? (error as { code: string }).code
    : undefined
}

function runGit(
  args: readonly string[],
  cwd: string,
  signal: AbortSignal,
  onProgress?: (progress: ParsedCloneProgress) => void,
): Promise<ProcessResult> {
  return new Promise((resolve) => {
    const child = spawn('git', args, {
      cwd,
      env: gitEnvironment(),
      stdio: ['ignore', 'ignore', 'pipe'],
      windowsHide: true,
      detached: process.platform !== 'win32',
    })
    let stderr = ''
    let progressText = ''
    let progressPercent = -1
    let aborted = false
    let killTimer: ReturnType<typeof setTimeout> | undefined
    let settled = false
    const abort = (): void => {
      if (aborted) return
      aborted = true
      terminateChild(child, 'SIGTERM')
      killTimer = setTimeout(() => terminateChild(child, 'SIGKILL'), 2_000)
    }
    const finish = (result: ProcessResult): void => {
      if (settled) return
      settled = true
      if (killTimer !== undefined) clearTimeout(killTimer)
      signal.removeEventListener('abort', abort)
      resolve(result)
    }
    child.stderr?.setEncoding('utf8')
    child.stderr?.on('data', (chunk: string) => {
      if (stderr.length < MAX_STDERR) stderr += chunk.slice(0, MAX_STDERR - stderr.length)
      if (onProgress === undefined) return
      progressText = (progressText + chunk).slice(-4096)
      const parsed = parseGitProgress(progressText)
      if (parsed === undefined || parsed.percent <= progressPercent) return
      progressPercent = parsed.percent
      onProgress(parsed)
    })
    child.once('error', (error: NodeJS.ErrnoException) => {
      finish({ kind: 'spawn-error', code: null, signal: null, stderr, aborted, ...(error.code === undefined ? {} : { errorCode: error.code }) })
    })
    child.once('close', (code, closeSignal) => {
      finish({ kind: 'closed', code, signal: closeSignal, stderr, aborted })
    })
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
  })
}

function terminalSignal(signal: NodeJS.Signals): number | NodeJS.Signals {
  return signal
}

function terminateChild(child: ReturnType<typeof spawn>, signal: NodeJS.Signals): void {
  const pid = child.pid
  if (pid === undefined) return
  if (process.platform !== 'win32') {
    try {
      process.kill(-pid, terminalSignal(signal))
      return
    } catch {
      // Fall through to the direct child handle when the process group is already gone.
    }
  }
  try {
    child.kill(signal)
  } catch {
    // The process already exited.
  }
}

function gitEnvironment(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: 'false',
    GCM_INTERACTIVE: 'never',
    GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? 'ssh -o BatchMode=yes',
    LC_ALL: 'C',
    LANG: 'C',
  }
}

function classifyFailure(stderr: string): { readonly code: CloneErrorCode; readonly message: string } {
  const lower = stderr.toLowerCase()
  let code: CloneErrorCode = 'clone-failed'
  if (/permission denied|authentication failed|could not read username|could not read password|terminal prompts disabled|invalid username or password|authorization failed|returned error: (?:401|403)\b/u.test(lower)) {
    code = 'authentication-failed'
  } else if (/repository not found|does not appear to be a git repository|returned error: 404\b|remote: not found/u.test(lower)) {
    code = 'repository-not-found'
  } else if (/could not resolve host|failed to connect|connection timed out|network is unreachable|connection refused|connection reset|operation timed out|temporary failure in name resolution|unable to access/u.test(lower)) {
    code = 'network-failed'
  }
  return { code, message: summarizeStderr(stderr) }
}

function summarizeStderr(stderr: string): string {
  const text = stderr.replace(/\u001b\[[0-?]*[ -/]*[@-~]/gu, '').trim()
  if (text === '') return 'Git could not clone the repository.'
  const lines = text.split(/\r?\n/u).map(line => line.trim()).filter(line => line !== '' && !line.startsWith('Cloning into'))
  const summary = lines.slice(-4).join(' ').replace(/\s+/gu, ' ')
  return summary.length > STDERR_SUMMARY_LIMIT ? `${summary.slice(0, STDERR_SUMMARY_LIMIT - 1)}…` : summary
}
