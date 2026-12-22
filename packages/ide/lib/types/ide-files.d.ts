type FsTarget = unknown;
type FsVersion = string;
interface FsDirEntry {
    readonly name: string;
    readonly type: 'file' | 'directory' | 'other';
    readonly target: FsTarget;
    readonly size?: number;
}
interface FsInfo {
    readonly version: FsVersion;
    readonly type: 'file' | 'directory' | 'other';
    readonly size?: number;
}
interface ExecHostRegistry {
    handle(value: string): unknown;
    get(handle: unknown): {
        readonly displayName?: string;
    } | undefined;
}
import type { IdeAsset, IdeDeleteRequest, IdeEntry, IdeEnvironment, IdeFileList, IdeImportExternalOutcome, IdeImportExternalRequest, IdePathOutcome, IdePathRequest, IdePortInfo, IdeReadResult, IdeRenameDirectoryRequest, IdeRenameRequest, IdeResult, IdeSearchRequest, IdeSearchResult, IdeTarget, IdeTypecheckDiagnostic, IdeTypecheckResult, IdeWriteOutcome, IdeWriteRequest } from './types.ts';
export declare function parseTypecheckOutput(output: string, root: string): {
    readonly errors: number;
    readonly warnings: number;
    readonly diagnostics: readonly IdeTypecheckDiagnostic[];
};
interface IdeFileSystem {
    resolve(path: string, options?: {
        readonly cwd?: string;
        readonly signal?: AbortSignal;
    }): Promise<FsTarget>;
    processPath(target: FsTarget): string;
    stat(target: FsTarget, signal?: AbortSignal): Promise<FsInfo | undefined>;
    listDir(target: FsTarget, signal?: AbortSignal): Promise<readonly FsDirEntry[]>;
    readText(target: FsTarget, signal?: AbortSignal): Promise<string>;
    writeText(target: FsTarget, content: string, expected: unknown, signal?: AbortSignal, policy?: unknown): Promise<{
        readonly version: FsVersion;
        readonly after: string;
    }>;
    moveFile(source: FsTarget, destination: FsTarget, options: unknown, signal?: AbortSignal, policy?: unknown): Promise<{
        readonly sourceDeleted: boolean;
        readonly destination: {
            readonly version: FsVersion;
        };
    }>;
    deleteFile(target: FsTarget, expected: unknown, signal?: AbortSignal, policy?: unknown): Promise<unknown>;
}
interface SessionLookup {
    get(sessionId: string): unknown;
}
interface WorkingDirectoryLookup {
    get(session: unknown): string;
    host(session: unknown): {
        readonly id: string;
        readonly cwd: string;
    } | undefined;
}
interface HostContext {
    readonly sessions: SessionLookup;
    readonly workingDirectory: WorkingDirectoryLookup;
    readonly fs: IdeFileSystem;
    readonly execHosts?: ExecHostRegistry;
    inject(names: readonly string[], callback: (scope: HostContext) => unknown): unknown;
    effect(work: () => unknown, label?: string): unknown;
}
export interface IdeOperations {
    target(sessionId: string): Promise<IdeResult<IdeTarget>>;
    list(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<readonly IdeEntry[]>>;
    read(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeReadResult>>;
    write(sessionId: string, request: IdeWriteRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>>;
    rename(sessionId: string, request: IdeRenameRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>>;
    remove(sessionId: string, request: IdeDeleteRequest, signal: AbortSignal): Promise<IdeResult<{
        readonly path: string;
    }>>;
    createDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    renameDirectory(sessionId: string, request: IdeRenameDirectoryRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    removeDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    reveal(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    ports(sessionId: string, signal: AbortSignal): Promise<IdeResult<readonly IdePortInfo[]>>;
    files(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeFileList>>;
    search(sessionId: string, request: IdeSearchRequest, signal: AbortSignal): Promise<IdeResult<IdeSearchResult>>;
    asset(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeAsset>>;
    environment(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeEnvironment>>;
    typecheck(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeTypecheckResult>>;
    importExternal(sessionId: string, request: IdeImportExternalRequest, signal: AbortSignal): Promise<IdeResult<IdeImportExternalOutcome>>;
}
export declare class IdeFiles implements IdeOperations {
    private readonly ctx;
    private execHosts;
    private execFilesConstructor;
    private readonly environmentCache;
    constructor(ctx: HostContext);
    target(sessionId: string): Promise<IdeResult<IdeTarget>>;
    list(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<readonly IdeEntry[]>>;
    read(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeReadResult>>;
    write(sessionId: string, request: IdeWriteRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>>;
    rename(sessionId: string, request: IdeRenameRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>>;
    remove(sessionId: string, request: IdeDeleteRequest, signal: AbortSignal): Promise<IdeResult<{
        readonly path: string;
    }>>;
    createDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    renameDirectory(sessionId: string, request: IdeRenameDirectoryRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    removeDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    importExternal(sessionId: string, request: IdeImportExternalRequest, signal: AbortSignal): Promise<IdeResult<IdeImportExternalOutcome>>;
    reveal(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>;
    ports(sessionId: string, signal: AbortSignal): Promise<IdeResult<readonly IdePortInfo[]>>;
    files(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeFileList>>;
    search(sessionId: string, request: IdeSearchRequest, signal: AbortSignal): Promise<IdeResult<IdeSearchResult>>;
    asset(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeAsset>>;
    environment(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeEnvironment>>;
    typecheck(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeTypecheckResult>>;
    private execFiles;
    private policy;
    private access;
    private resolve;
    private run;
    private failure;
}
export {};
//# sourceMappingURL=ide-files.d.ts.map