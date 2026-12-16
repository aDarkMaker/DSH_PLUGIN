import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { CloneFromUrlFrame, CloneFromUrlRequest, CloneFromUrlResult } from './types.ts';
export type * from './types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        gitWorkspace: GitWorkspaceService;
    }
}
export declare class GitWorkspaceService extends TypertRemoteService {
    private readonly lifecycle;
    constructor(ctx: Context);
    cloneFromUrl(request: CloneFromUrlRequest, signal: AbortSignal): Promise<CloneFromUrlResult>;
    cloneFromUrlStream(request: CloneFromUrlRequest, signal: AbortSignal): AsyncIterable<CloneFromUrlFrame>;
    private cloneWithProgress;
}
export default GitWorkspaceService;
//# sourceMappingURL=index.d.ts.map