export type CloneErrorCode = 'invalid-url' | 'invalid-parent' | 'invalid-name' | 'destination-exists' | 'git-unavailable' | 'cancelled' | 'authentication-failed' | 'repository-not-found' | 'network-failed' | 'clone-failed';
export interface CloneFromUrlRequest {
    readonly url: string;
    readonly parentDirectory: string;
    readonly directoryName: string;
}
export type CloneProgressPhase = 'preparing' | 'receiving' | 'resolving' | 'updating';
export interface CloneProgress {
    readonly phase: CloneProgressPhase;
    readonly percent: number;
}
export type CloneFromUrlFrame = {
    readonly type: 'progress';
    readonly progress: CloneProgress;
} | {
    readonly type: 'result';
    readonly result: CloneFromUrlResult;
};
export interface CloneFromUrlError {
    readonly code: CloneErrorCode;
    readonly message: string;
}
export interface CloneFromUrlResult {
    readonly ok: boolean;
    readonly path?: string;
    readonly error?: CloneFromUrlError;
}
//# sourceMappingURL=types.d.ts.map