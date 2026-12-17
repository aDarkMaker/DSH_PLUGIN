import type { GitBranch, GitCommit, GitFileChange, GitHead } from './types.ts';
export interface ParsedStatus {
    readonly head: GitHead;
    readonly changes: readonly GitFileChange[];
}
export declare function parseStatusV2(output: string): ParsedStatus;
export declare function parseBranches(output: string, head: GitHead | undefined): GitBranch[];
export declare function addUnbornBranch(branches: GitBranch[], head: GitHead | undefined): GitBranch[];
export declare function parseGraph(output: string): GitCommit[];
export declare function countDiffLines(text: string): {
    additions: number;
    deletions: number;
};
//# sourceMappingURL=git-parsers.d.ts.map