export type IdeErrorCode = 'BAD_PATH' | 'SESSION_NOT_FOUND' | 'HOST_UNAVAILABLE' | 'NOT_FOUND' | 'NOT_A_FILE' | 'NOT_A_DIRECTORY' | 'OUTSIDE_WORKSPACE' | 'STALE_VERSION' | 'ALREADY_EXISTS' | 'PERMISSION_DENIED' | 'FILE_TOO_LARGE' | 'IO_ERROR' | 'ABORTED';
export interface IdeError {
    readonly code: IdeErrorCode;
    readonly message: string;
}
export type IdeResult<T> = {
    readonly ok: true;
    readonly value: T;
} | {
    readonly ok: false;
    readonly error: IdeError;
};
export interface IdeTarget {
    readonly sessionId: string;
    readonly root: string;
    readonly hostId: string | null;
    readonly hostLabel: string;
    readonly remote: boolean;
}
export interface IdeEntry {
    readonly name: string;
    readonly path: string;
    readonly kind: 'file' | 'directory' | 'other';
    readonly size?: number;
}
export type IdeLineEnding = 'lf' | 'crlf' | 'none';
export interface IdeTextFile {
    readonly kind: 'text';
    readonly path: string;
    readonly content: string;
    readonly version: string;
    readonly size: number;
    readonly eol: IdeLineEnding;
}
export interface IdeBinaryFile {
    readonly kind: 'binary';
    readonly path: string;
    readonly size?: number;
}
export interface IdeTooLargeFile {
    readonly kind: 'too-large';
    readonly path: string;
    readonly size?: number;
}
export type IdeReadResult = IdeTextFile | IdeBinaryFile | IdeTooLargeFile;
export interface IdeWriteRequest {
    readonly path: string;
    readonly content: string;
    readonly version: string | null;
    readonly eol: IdeLineEnding;
    readonly force?: boolean;
}
export interface IdeWriteOutcome {
    readonly path: string;
    readonly version: string;
    readonly size: number;
}
export interface IdeRenameRequest {
    readonly from: string;
    readonly to: string;
    readonly version?: string;
}
export interface IdeDeleteRequest {
    readonly path: string;
    readonly version?: string;
}
export interface IdePathRequest {
    readonly path: string;
}
export interface IdeRenameDirectoryRequest {
    readonly from: string;
    readonly to: string;
}
export interface IdePathOutcome {
    readonly path: string;
}
export interface IdePortInfo {
    readonly port: number;
    readonly addresses: readonly string[];
    readonly pid?: number;
    readonly process?: string;
}
export interface IdeFileList {
    readonly paths: readonly string[];
    readonly truncated: boolean;
}
export interface IdeSearchRequest {
    readonly query: string;
    readonly caseSensitive?: boolean;
    readonly wholeWord?: boolean;
    readonly regex?: boolean;
    readonly limit?: number;
}
export interface IdeSearchMatch {
    readonly path: string;
    readonly line: number;
    readonly column: number;
    readonly preview: string;
    readonly ranges: readonly {
        readonly start: number;
        readonly end: number;
    }[];
}
export interface IdeSearchResult {
    readonly matches: readonly IdeSearchMatch[];
    readonly truncated: boolean;
    readonly filesScanned: number;
    readonly durationMs: number;
}
export interface IdeAsset {
    readonly path: string;
    readonly mime: string;
    readonly base64: string;
    readonly size: number;
}
export interface IdeEnvironment {
    readonly frameworks: readonly {
        readonly id: string;
        readonly label: string;
        readonly version?: string;
    }[];
    readonly runtimes: readonly {
        readonly id: string;
        readonly label: string;
        readonly version?: string;
    }[];
    readonly packageManager?: {
        readonly name: string;
        readonly version?: string;
    };
    readonly gitBranch?: string;
    readonly typescript?: {
        readonly version: string;
        readonly source: 'local' | 'workspace';
    };
}
export interface IdeTypecheckDiagnostic {
    readonly path: string;
    readonly line: number;
    readonly column: number;
    readonly code: string;
    readonly message: string;
}
export interface IdeTypecheckResult {
    readonly state: 'ok' | 'errors' | 'unavailable' | 'timed-out';
    readonly errors: number;
    readonly warnings: number;
    readonly diagnostics: readonly IdeTypecheckDiagnostic[];
    readonly durationMs: number;
    readonly message?: string;
}
export interface IdeWindowOutcome {
    readonly opened: true;
}
export interface IdeFolderPickOutcome {
    readonly path: string | null;
}
export interface IdeImportExternalRequest {
    readonly paths: readonly string[];
    readonly directory: string;
}
export interface IdeImportExternalOutcome {
    readonly paths: readonly string[];
}
//# sourceMappingURL=types.d.ts.map