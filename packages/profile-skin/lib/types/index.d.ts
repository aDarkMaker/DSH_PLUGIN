import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { SaveSkinRequest, SkinResult } from './types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        profileSkin: ProfileSkinService;
    }
}
export declare class ProfileSkinService extends TypertRemoteService {
    private readonly store;
    constructor(ctx: Context);
    readSkin(): Promise<SkinResult>;
    writeSkin(request: SaveSkinRequest): Promise<SkinResult>;
    clearSkin(): Promise<SkinResult>;
}
export type * from './types.ts';
export default ProfileSkinService;
//# sourceMappingURL=index.d.ts.map