import { type SaveSkinRequest, type SkinResult } from './types.ts';
export declare class ProfileSkinStore {
    private readonly stateFile;
    private readonly directory;
    private queue;
    constructor(directory: string);
    get(): Promise<SkinResult>;
    save(request: SaveSkinRequest): Promise<SkinResult>;
    reset(): Promise<SkinResult>;
    private serial;
    private storageMessage;
    private ensureDirectory;
    private readStored;
    private writeState;
    private existingImageFile;
    private readImageFile;
    private snapshotOf;
    private readSnapshot;
    private saveImpl;
    private writeImageFile;
}
//# sourceMappingURL=store.d.ts.map