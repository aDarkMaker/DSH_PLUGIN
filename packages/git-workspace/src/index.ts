import path from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { cloneInto, validateParentDirectory } from './git-clone.ts'
import { normalizeRepositoryUrl, validateDirectoryName } from './repository-url.ts'
import type {
  CloneFromUrlFrame, CloneFromUrlRequest, CloneFromUrlResult,
} from './types.ts'

export type * from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    gitWorkspace: GitWorkspaceService
  }
}

export class GitWorkspaceService extends TypertRemoteService {
  private readonly lifecycle = new AbortController()

  constructor(ctx: Context) {
    super(ctx, 'gitWorkspace')
    ctx.effect(() => () => {
      this.lifecycle.abort()
    }, 'git-workspace: cancel active clones on dispose')
  }

  @Remote('cloneFromUrl')
  async cloneFromUrl(request: CloneFromUrlRequest, signal: AbortSignal): Promise<CloneFromUrlResult> {
    return this.cloneWithProgress(request, signal)
  }

  @Remote({ mode: 'stream' })
  async *cloneFromUrlStream(request: CloneFromUrlRequest, signal: AbortSignal): AsyncIterable<CloneFromUrlFrame> {
    const queue: CloneFromUrlFrame[] = []
    let wake: (() => void) | undefined
    let finished = false
    let failed = false
    let terminalError: unknown
    const enqueue = (frame: CloneFromUrlFrame): void => {
      queue.push(frame)
      wake?.()
      wake = undefined
    }
    const work = this.cloneWithProgress(request, signal, progress => {
      enqueue({ type: 'progress', progress })
    }).then(
      result => { enqueue({ type: 'result', result }) },
      (error: unknown) => {
        failed = true
        terminalError = error
      },
    ).finally(() => {
      finished = true
      wake?.()
      wake = undefined
    })

    try {
      while (true) {
        while (queue.length > 0) yield queue.shift()!
        if (finished) break
        await new Promise<void>(resolve => { wake = resolve })
      }
      if (failed) throw terminalError
    } finally {
      void work
    }
  }

  private async cloneWithProgress(
    request: CloneFromUrlRequest,
    signal: AbortSignal,
    onProgress?: (progress: { readonly phase: 'preparing' | 'receiving' | 'resolving' | 'updating'; readonly percent: number }) => void,
  ): Promise<CloneFromUrlResult> {
    const repository = normalizeRepositoryUrl(request.url)
    if (!repository.ok) return { ok: false, error: { code: 'invalid-url', message: repository.reason } }
    const parentError = await validateParentDirectory(request.parentDirectory)
    if (parentError !== undefined) return parentError
    const nameError = validateDirectoryName(request.directoryName)
    if (nameError !== undefined) return { ok: false, error: { code: 'invalid-name', message: nameError } }
    const targetDirectory = path.resolve(request.parentDirectory, request.directoryName.trim())
    const combinedSignal = AbortSignal.any([signal, this.lifecycle.signal])
    return cloneInto(request.parentDirectory, targetDirectory, repository.url, {
      signal: combinedSignal,
      ...(onProgress === undefined ? {} : { onProgress }),
    })
  }
}

export default GitWorkspaceService
