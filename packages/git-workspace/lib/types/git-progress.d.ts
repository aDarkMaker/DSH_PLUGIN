import type { CloneProgressPhase } from './types.ts';
export interface ParsedCloneProgress {
    readonly phase: CloneProgressPhase;
    readonly percent: number;
}
export declare function parseGitProgress(text: string): ParsedCloneProgress | undefined;
//# sourceMappingURL=git-progress.d.ts.map