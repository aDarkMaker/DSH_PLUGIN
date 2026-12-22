import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { IdeAsset, IdeDeleteRequest, IdeEntry, IdeEnvironment, IdeFileList, IdeImportExternalRequest, IdeImportExternalOutcome, IdePathOutcome, IdePathRequest, IdePortInfo, IdeReadResult, IdeRenameDirectoryRequest, IdeRenameRequest, IdeResult, IdeSearchRequest, IdeSearchResult, IdeTarget, IdeTypecheckResult, IdeWriteOutcome, IdeFolderPickOutcome, IdeWriteRequest, IdeWindowOutcome } from './types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        codeIde: CodeIdeService;
    }
}
export declare class CodeIdeService extends TypertRemoteService {
    static inject: string[];
    private readonly files;
    private readonly context;
    constructor(ctx: Context);
    private windowUrl;
    private launchWindow;
    openWindow(sessionId: string): Promise<IdeResult<IdeWindowOutcome>>;
    pickFolder(sessionId: string): Promise<IdeResult<IdeFolderPickOutcome>>;
    target(sessionId: string): Promise<IdeResult<IdeTarget>>;
    importExternal(sessionId: string, request: IdeImportExternalRequest, signal: AbortSignal): Promise<IdeResult<IdeImportExternalOutcome>>;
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
    filesOf(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeFileList>>;
    search(sessionId: string, request: IdeSearchRequest, signal: AbortSignal): Promise<IdeResult<IdeSearchResult>>;
    asset(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeAsset>>;
    environment(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeEnvironment>>;
    typecheck(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeTypecheckResult>>;
}
export type * from './types.ts';
export default CodeIdeService;
//# sourceMappingURL=index.d.ts.map