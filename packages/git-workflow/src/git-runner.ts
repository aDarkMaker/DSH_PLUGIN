import { spawn } from 'node:child_process'

export interface GitRunOptions {
  readonly signal?: AbortSignal | undefined
  readonly timeoutMs?: number | undefined
  readonly maxOutputBytes?: number | undefined
  readonly readOnly?: boolean | undefined
}

export interface GitRunResult {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
  readonly stdout: string
  readonly stderr: string
  readonly aborted: boolean
  readonly timedOut: boolean
  readonly stdoutTruncated: boolean
  readonly stderrTruncated: boolean
  readonly spawnError?: string
}

const DEFAULT_TIMEOUT_MS = 20_000
const DEFAULT_MAX_OUTPUT = 8 * 1024 * 1024

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function runGit(
  args: readonly string[],
  cwd: string,
  options: GitRunOptions = {},
): Promise<GitRunResult> {
  return new Promise((resolve) => {
    if (options.signal?.aborted === true) {
      resolve({
        code: null, signal: null, stdout: '', stderr: '', aborted: true, timedOut: false,
        stdoutTruncated: false, stderrTruncated: false,
      })
      return
    }
    let child: ReturnType<typeof spawn>
    try {
      child = spawn('git', [...args], {
        cwd,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          ...(options.readOnly === true ? { GIT_OPTIONAL_LOCKS: '0' } : {}),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch (error: unknown) {
      resolve({
        code: null, signal: null, stdout: '', stderr: '', aborted: false, timedOut: false,
        stdoutTruncated: false, stderrTruncated: false, spawnError: messageOf(error),
      })
      return
    }

    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    let stdoutBytes = 0
    let stderrBytes = 0
    let stdoutTruncated = false
    let stderrTruncated = false
    let aborted = false
    let timedOut = false
    let settled = false

    const collect = (
      chunks: Buffer[], value: Buffer, used: number, max: number, markTruncated: () => void,
    ): number => {
      if (used >= max) {
        markTruncated()
        return used
      }
      const remaining = max - used
      chunks.push(value.length > remaining ? value.subarray(0, remaining) : value)
      if (value.length > remaining) markTruncated()
      return used + Math.min(value.length, remaining)
    }

    child.stdout?.on('data', (value: Buffer) => {
      stdoutBytes = collect(stdout, value, stdoutBytes, options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT, () => {
        stdoutTruncated = true
      })
    })
    child.stderr?.on('data', (value: Buffer) => {
      stderrBytes = collect(stderr, value, stderrBytes, options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT, () => {
        stderrTruncated = true
      })
    })

    const finish = (result: Pick<GitRunResult, 'code' | 'signal' | 'spawnError'>): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      resolve({
        ...result,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        aborted,
        timedOut,
        stdoutTruncated,
        stderrTruncated,
      })
    }

    const terminate = (): void => {
      if (child.exitCode !== null || child.signalCode !== null) return
      child.kill('SIGTERM')
    }
    const onAbort = (): void => {
      aborted = true
      terminate()
    }
    options.signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => {
      timedOut = true
      terminate()
    }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS)

    child.once('error', (error: unknown) => {
      const errorCode = (error as NodeJS.ErrnoException).code
      finish({ code: null, signal: null, spawnError: errorCode ?? messageOf(error) })
    })
    child.once('close', (code: number | null, signal: NodeJS.Signals | null) => {
      finish({ code, signal })
    })
  })
}

export function describeRunFailure(result: GitRunResult): { code: string; message: string } {
  if (result.aborted) return { code: 'cancelled', message: '操作已取消' }
  if (result.timedOut) return { code: 'timeout', message: 'Git 命令执行超时' }
  if (result.spawnError === 'ENOENT') return { code: 'git-unavailable', message: '未安装 Git 或无法启动 git' }
  const lines = result.stderr.trim().split('\n').filter(line => line.trim() !== '')
  const detailLine = lines.find(line => /^(fatal|error):/i.test(line.trim())) ?? lines.at(-1) ?? ''
  const detail = detailLine.replace(/^(fatal|error):\s*/i, '').trim()
  return {
    code: 'command-failed',
    message: detail === '' ? `Git 命令失败（退出码 ${String(result.code ?? 'unknown')}）` : detail.slice(0, 500),
  }
}
