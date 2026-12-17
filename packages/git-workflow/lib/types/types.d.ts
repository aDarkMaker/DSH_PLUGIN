export type GitState = 'ok' | 'not-repo' | 'git-unavailable' | 'error';
export interface GitError {
    readonly code: string;
    readonly message: string;
}
export interface GitRepository {
    readonly root: string;
    readonly name: string;
}
export interface GitHead {
    readonly branch: string | null;
    readonly detached: boolean;
    readonly unborn: boolean;
    readonly oid: string | null;
    readonly upstream: string | null;
    readonly ahead: number;
    readonly behind: number;
}
export type GitChangeKind = 'added' | 'modified' | 'deleted' | 'renamed' | 'copied' | 'type-change' | 'untracked' | 'conflict' | 'unknown';
export interface GitFileChange {
    readonly path: string;
    readonly originalPath?: string;
    readonly indexStatus: string;
    readonly worktreeStatus: string;
    readonly staged: boolean;
    readonly unstaged: boolean;
    readonly untracked: boolean;
    readonly conflicted: boolean;
    readonly kind: GitChangeKind;
}
export interface GitBranch {
    readonly name: string;
    readonly ref: string;
    readonly remote: boolean;
    readonly current: boolean;
    readonly upstream: string | null;
    readonly ahead: number;
    readonly behind: number;
    readonly tip: string;
    readonly tipShort: string;
    readonly authoredAt: string;
    readonly author: string;
    readonly subject: string;
}
export interface GitMergeState {
    readonly inProgress: boolean;
}
export interface GitSnapshot {
    readonly state: GitState;
    readonly error?: GitError;
    readonly workspaceId: string;
    readonly repository?: GitRepository;
    readonly head?: GitHead;
    readonly changes: readonly GitFileChange[];
    readonly branches: readonly GitBranch[];
    readonly remotes: readonly string[];
    readonly merge: GitMergeState;
    readonly truncated: boolean;
    readonly fetchedAt: number;
}
export interface GitCommit {
    readonly hash: string;
    readonly shortHash: string;
    readonly parents: readonly string[];
    readonly author: string;
    readonly authorEmail: string;
    readonly authoredAt: string;
    readonly subject: string;
    readonly decorations: readonly string[];
}
export interface GitGraphPage {
    readonly state: GitState;
    readonly error?: GitError;
    readonly commits: readonly GitCommit[];
    readonly hasMore: boolean;
}
export interface GitGraphRequest {
    readonly skip?: number;
    readonly limit?: number;
}
export type GitDiffMode = 'staged' | 'unstaged' | 'untracked';
export interface GitDiffRequest {
    readonly path: string;
    readonly mode: GitDiffMode;
}
export interface GitDiff {
    readonly state: 'ok' | 'empty' | 'binary' | 'error';
    readonly error?: GitError;
    readonly text: string;
    readonly additions: number;
    readonly deletions: number;
    readonly truncated: boolean;
}
export interface GitActionResult {
    readonly ok: boolean;
    readonly error?: GitError;
}
export interface GitStageRequest {
    readonly paths?: readonly string[];
    readonly all?: boolean;
}
export interface GitPathsRequest {
    readonly paths: readonly string[];
}
export interface GitBranchRequest {
    readonly name: string;
}
export interface GitCommitRequest {
    readonly message: string;
}
export interface GitPublishRequest {
    readonly remote?: string;
}
//# sourceMappingURL=types.d.ts.map