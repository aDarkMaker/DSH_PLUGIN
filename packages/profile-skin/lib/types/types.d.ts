export type SkinAvatarKind = 'official' | 'custom';
export type SkinErrorCode = 'avatar-kind-invalid' | 'nickname-invalid' | 'nickname-too-long' | 'avatar-required' | 'image-too-large' | 'image-invalid' | 'background-too-large' | 'background-invalid' | 'nothing-customized' | 'storage-failed';
export interface SkinSnapshot {
    readonly enabled: boolean;
    readonly nickname: string;
    readonly avatarKind: SkinAvatarKind;
    readonly avatarRevision: string;
    readonly customAvatarDataUrl: string;
    readonly backgroundRevision: string;
    readonly customBackgroundDataUrl: string;
}
export interface SaveSkinRequest {
    readonly enabled: boolean;
    readonly nickname: string;
    readonly avatarKind: SkinAvatarKind;
    readonly customAvatarDataUrl?: string;
    readonly customBackgroundDataUrl?: string;
    readonly removeBackground?: boolean;
}
export interface SkinError {
    readonly code: SkinErrorCode;
    readonly message: string;
}
export interface SkinResult {
    readonly ok: boolean;
    readonly snapshot?: SkinSnapshot;
    readonly error?: SkinError;
}
//# sourceMappingURL=types.d.ts.map