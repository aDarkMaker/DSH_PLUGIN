import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { IdePrettierFormatRequest, IdePrettierFormatResult } from './types.ts';
export type * from './types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        idePrettier: IdePrettierService;
    }
}
export declare class IdePrettierService extends TypertRemoteService {
    constructor(ctx: Context);
    format(request: IdePrettierFormatRequest, signal: AbortSignal): Promise<IdePrettierFormatResult>;
}
export default IdePrettierService;
//# sourceMappingURL=index.d.ts.map