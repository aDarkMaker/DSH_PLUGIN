import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import {
  abortMerge, commit, createBranch, discard, fetchAll, mergeBranch, publish, pull, push, readDiff, readGraph,
  readSnapshot, stage, switchBranch, unstage,
} from './git-service.ts'
import type {
  GitActionResult, GitBranchRequest, GitCommitRequest, GitDiff, GitDiffRequest, GitGraphPage, GitGraphRequest,
  GitPathsRequest, GitPublishRequest, GitSnapshot, GitStageRequest,
} from './types.ts'

interface WorkspaceRecord {
  readonly id: string
  readonly path: string
  readonly title: string
}

interface WorkspaceRegistry {
  list(): readonly WorkspaceRecord[]
}

interface HostContext extends Context {
  readonly workspaceRegistry?: WorkspaceRegistry
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    gitWorkflow: GitWorkflowService
  }
}

export class GitWorkflowService extends TypertRemoteService {
  static inject = ['workspaceRegistry']

  constructor(ctx: Context) {
    super(ctx, 'gitWorkflow')
  }

  private workspacePath(workspaceId: string): string {
    const registry = (this.ctx as HostContext).workspaceRegistry
    if (registry === undefined) throw new Error('Workspace registry is unavailable')
    const record = registry.list().find(candidate => String(candidate.id) === workspaceId)
    if (record === undefined) throw new Error('Workspace not found')
    return record.path
  }

  @Remote('snapshot')
  snapshot(workspaceId: string, signal: AbortSignal): Promise<GitSnapshot> {
    return readSnapshot(workspaceId, this.workspacePath(workspaceId), signal)
  }

  @Remote('graph')
  graph(workspaceId: string, request: GitGraphRequest, signal: AbortSignal): Promise<GitGraphPage> {
    return readGraph(workspaceId, this.workspacePath(workspaceId), request, signal)
  }

  @Remote('diff')
  diff(workspaceId: string, request: GitDiffRequest, signal: AbortSignal): Promise<GitDiff> {
    return readDiff(workspaceId, this.workspacePath(workspaceId), request, signal)
  }

  @Remote('switchBranch')
  switchBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult> {
    return switchBranch(this.workspacePath(workspaceId), request)
  }

  @Remote('createBranch')
  createBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult> {
    return createBranch(this.workspacePath(workspaceId), request)
  }

  @Remote('mergeBranch')
  mergeBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult> {
    return mergeBranch(this.workspacePath(workspaceId), request)
  }

  @Remote('abortMerge')
  abortMerge(workspaceId: string): Promise<GitActionResult> {
    return abortMerge(this.workspacePath(workspaceId))
  }

  @Remote('stage')
  stage(workspaceId: string, request: GitStageRequest): Promise<GitActionResult> {
    return stage(this.workspacePath(workspaceId), request)
  }

  @Remote('unstage')
  unstage(workspaceId: string, request: GitStageRequest): Promise<GitActionResult> {
    return unstage(this.workspacePath(workspaceId), request)
  }

  @Remote('discard')
  discard(workspaceId: string, request: GitPathsRequest): Promise<GitActionResult> {
    return discard(this.workspacePath(workspaceId), request)
  }

  @Remote('commit')
  commit(workspaceId: string, request: GitCommitRequest): Promise<GitActionResult> {
    return commit(this.workspacePath(workspaceId), request)
  }

  @Remote('fetch')
  fetch(workspaceId: string): Promise<GitActionResult> {
    return fetchAll(this.workspacePath(workspaceId))
  }

  @Remote('pull')
  pull(workspaceId: string): Promise<GitActionResult> {
    return pull(this.workspacePath(workspaceId))
  }

  @Remote('push')
  push(workspaceId: string): Promise<GitActionResult> {
    return push(this.workspacePath(workspaceId))
  }

  @Remote('publish')
  publish(workspaceId: string, request: GitPublishRequest): Promise<GitActionResult> {
    return publish(this.workspacePath(workspaceId), request)
  }
}

export type * from './types.ts'

export default GitWorkflowService
