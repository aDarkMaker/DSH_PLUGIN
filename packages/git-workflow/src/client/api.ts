import type {
  GitActionResult, GitBranchRequest, GitCommitRequest, GitDiff, GitDiffRequest, GitGraphPage, GitGraphRequest,
  GitPathsRequest, GitPublishRequest, GitSnapshot, GitStageRequest,
} from '../types.ts'

export type RemoteResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown }

export interface GitWorkflowRemote {
  snapshot(workspaceId: string, signal: AbortSignal): Promise<RemoteResult<GitSnapshot>>
  graph(workspaceId: string, request: GitGraphRequest, signal: AbortSignal): Promise<RemoteResult<GitGraphPage>>
  diff(workspaceId: string, request: GitDiffRequest, signal: AbortSignal): Promise<RemoteResult<GitDiff>>
  switchBranch(workspaceId: string, request: GitBranchRequest): Promise<RemoteResult<GitActionResult>>
  createBranch(workspaceId: string, request: GitBranchRequest): Promise<RemoteResult<GitActionResult>>
  mergeBranch(workspaceId: string, request: GitBranchRequest): Promise<RemoteResult<GitActionResult>>
  abortMerge(workspaceId: string): Promise<RemoteResult<GitActionResult>>
  stage(workspaceId: string, request: GitStageRequest): Promise<RemoteResult<GitActionResult>>
  unstage(workspaceId: string, request: GitStageRequest): Promise<RemoteResult<GitActionResult>>
  discard(workspaceId: string, request: GitPathsRequest): Promise<RemoteResult<GitActionResult>>
  commit(workspaceId: string, request: GitCommitRequest): Promise<RemoteResult<GitActionResult>>
  fetch(workspaceId: string): Promise<RemoteResult<GitActionResult>>
  pull(workspaceId: string): Promise<RemoteResult<GitActionResult>>
  push(workspaceId: string): Promise<RemoteResult<GitActionResult>>
  publish(workspaceId: string, request: GitPublishRequest): Promise<RemoteResult<GitActionResult>>
}

export interface GitWorkflowApi {
  readonly raw: GitWorkflowRemote
  snapshot(workspaceId: string, signal: AbortSignal): Promise<GitSnapshot>
  graph(workspaceId: string, request: GitGraphRequest, signal: AbortSignal): Promise<GitGraphPage>
  diff(workspaceId: string, request: GitDiffRequest, signal: AbortSignal): Promise<GitDiff>
  switchBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult>
  createBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult>
  mergeBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult>
  abortMerge(workspaceId: string): Promise<GitActionResult>
  stage(workspaceId: string, request: GitStageRequest): Promise<GitActionResult>
  unstage(workspaceId: string, request: GitStageRequest): Promise<GitActionResult>
  discard(workspaceId: string, request: GitPathsRequest): Promise<GitActionResult>
  commit(workspaceId: string, request: GitCommitRequest): Promise<GitActionResult>
  fetch(workspaceId: string): Promise<GitActionResult>
  pull(workspaceId: string): Promise<GitActionResult>
  push(workspaceId: string): Promise<GitActionResult>
  publish(workspaceId: string, request: GitPublishRequest): Promise<GitActionResult>
}

function textOfError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { readonly message?: unknown; readonly code?: unknown }
    if (typeof candidate.message === 'string' && candidate.message.trim() !== '') return candidate.message
    if (typeof candidate.code === 'string') return candidate.code
  }
  return String(error)
}

export function errorMessage(error: unknown): string {
  return textOfError(error)
}

export function createGitWorkflowApi(remote: GitWorkflowRemote): GitWorkflowApi {
  const unwrap = async <T>(operation: Promise<RemoteResult<T>>): Promise<T> => {
    const result = await operation
    if (!result.ok) throw new Error(textOfError(result.error))
    return result.value
  }
  return {
    raw: remote,
    snapshot: (workspaceId, signal) => unwrap(remote.snapshot(workspaceId, signal)),
    graph: (workspaceId, request, signal) => unwrap(remote.graph(workspaceId, request, signal)),
    diff: (workspaceId, request, signal) => unwrap(remote.diff(workspaceId, request, signal)),
    switchBranch: (workspaceId, request) => unwrap(remote.switchBranch(workspaceId, request)),
    createBranch: (workspaceId, request) => unwrap(remote.createBranch(workspaceId, request)),
    mergeBranch: (workspaceId, request) => unwrap(remote.mergeBranch(workspaceId, request)),
    abortMerge: workspaceId => unwrap(remote.abortMerge(workspaceId)),
    stage: (workspaceId, request) => unwrap(remote.stage(workspaceId, request)),
    unstage: (workspaceId, request) => unwrap(remote.unstage(workspaceId, request)),
    discard: (workspaceId, request) => unwrap(remote.discard(workspaceId, request)),
    commit: (workspaceId, request) => unwrap(remote.commit(workspaceId, request)),
    fetch: workspaceId => unwrap(remote.fetch(workspaceId)),
    pull: workspaceId => unwrap(remote.pull(workspaceId)),
    push: workspaceId => unwrap(remote.push(workspaceId)),
    publish: (workspaceId, request) => unwrap(remote.publish(workspaceId, request)),
  }
}
