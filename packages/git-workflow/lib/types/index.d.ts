import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { GitActionResult, GitBranchRequest, GitCommitRequest, GitDiff, GitDiffRequest, GitGraphPage, GitGraphRequest, GitPathsRequest, GitPublishRequest, GitSnapshot, GitStageRequest } from './types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        gitWorkflow: GitWorkflowService;
    }
}
export declare class GitWorkflowService extends TypertRemoteService {
    static inject: string[];
    constructor(ctx: Context);
    private workspacePath;
    snapshot(workspaceId: string, signal: AbortSignal): Promise<GitSnapshot>;
    graph(workspaceId: string, request: GitGraphRequest, signal: AbortSignal): Promise<GitGraphPage>;
    diff(workspaceId: string, request: GitDiffRequest, signal: AbortSignal): Promise<GitDiff>;
    switchBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult>;
    createBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult>;
    mergeBranch(workspaceId: string, request: GitBranchRequest): Promise<GitActionResult>;
    abortMerge(workspaceId: string): Promise<GitActionResult>;
    stage(workspaceId: string, request: GitStageRequest): Promise<GitActionResult>;
    unstage(workspaceId: string, request: GitStageRequest): Promise<GitActionResult>;
    discard(workspaceId: string, request: GitPathsRequest): Promise<GitActionResult>;
    commit(workspaceId: string, request: GitCommitRequest): Promise<GitActionResult>;
    fetch(workspaceId: string): Promise<GitActionResult>;
    pull(workspaceId: string): Promise<GitActionResult>;
    push(workspaceId: string): Promise<GitActionResult>;
    publish(workspaceId: string, request: GitPublishRequest): Promise<GitActionResult>;
}
export type * from './types.ts';
export default GitWorkflowService;
//# sourceMappingURL=index.d.ts.map