export interface GitRunOptions {
    readonly signal?: AbortSignal | undefined;
    readonly timeoutMs?: number | undefined;
    readonly maxOutputBytes?: number | undefined;
    readonly readOnly?: boolean | undefined;
}
export interface GitRunResult {
    readonly code: number | null;
    readonly signal: NodeJS.Signals | null;
    readonly stdout: string;
    readonly stderr: string;
    readonly aborted: boolean;
    readonly timedOut: boolean;
    readonly stdoutTruncated: boolean;
    readonly stderrTruncated: boolean;
    readonly spawnError?: string;
}
export declare function runGit(args: readonly string[], cwd: string, options?: GitRunOptions): Promise<GitRunResult>;
export declare function describeRunFailure(result: GitRunResult): {
    code: string;
    message: string;
};
//# sourceMappingURL=git-runner.d.ts.map