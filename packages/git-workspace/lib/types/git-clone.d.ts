import { type ParsedCloneProgress } from './git-progress.ts';
import type { CloneFromUrlError, CloneFromUrlResult } from './types.ts';
interface Failure {
    readonly ok: false;
    readonly error: CloneFromUrlError;
}
export declare function cloneInto(parentDirectory: string, targetDirectory: string, url: string, options: {
    readonly signal: AbortSignal;
    readonly manageLifecycle?: boolean;
    readonly onProgress?: (progress: ParsedCloneProgress) => void;
}): Promise<CloneFromUrlResult>;
export declare function validateParentDirectory(parentDirectory: string): Promise<Failure | undefined>;
export {};
//# sourceMappingURL=git-clone.d.ts.map