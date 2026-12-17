import type { GitActionResult, GitBranchRequest, GitCommitRequest, GitDiff, GitDiffRequest, GitGraphPage, GitGraphRequest, GitPathsRequest, GitPublishRequest, GitSnapshot, GitStageRequest } from './types.ts';
export declare function isSafeRelativePath(value: string): boolean;
export declare function readSnapshot(workspaceId: string, workspacePath: string, signal?: AbortSignal): Promise<GitSnapshot>;
export declare function readGraph(workspaceId: string, workspacePath: string, request: GitGraphRequest, signal?: AbortSignal): Promise<GitGraphPage>;
export declare function readDiff(workspaceId: string, workspacePath: string, request: GitDiffRequest, signal?: AbortSignal): Promise<GitDiff>;
export declare function switchBranch(workspacePath: string, request: GitBranchRequest, signal?: AbortSignal): Promise<GitActionResult>;
export declare function createBranch(workspacePath: string, request: GitBranchRequest, signal?: AbortSignal): Promise<GitActionResult>;
export declare function mergeBranch(workspacePath: string, request: GitBranchRequest, signal?: AbortSignal): Promise<GitActionResult>;
export declare function abortMerge(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult>;
export declare function stage(workspacePath: string, request: GitStageRequest, signal?: AbortSignal): Promise<GitActionResult>;
export declare function unstage(workspacePath: string, request: GitStageRequest, signal?: AbortSignal): Promise<GitActionResult>;
export declare function discard(workspacePath: string, request: GitPathsRequest, signal?: AbortSignal): Promise<GitActionResult>;
export declare function commit(workspacePath: string, request: GitCommitRequest, signal?: AbortSignal): Promise<GitActionResult>;
export declare function fetchAll(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult>;
export declare function pull(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult>;
export declare function push(workspacePath: string, signal?: AbortSignal): Promise<GitActionResult>;
export declare function publish(workspacePath: string, request: GitPublishRequest, signal?: AbortSignal): Promise<GitActionResult>;
//# sourceMappingURL=git-service.d.ts.map