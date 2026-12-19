export type SkinAvatarKind = 'official' | 'custom'

export const SKIN_BRAND_IDS = [
  'claude',
  'cursor',
  'codex',
  'github-copilot',
  'gemini-cli',
  'windsurf',
  'cline',
  'opencode',
  'zed',
  'trae',
  'amp',
  'jetbrains',
] as const

export type SkinBrand = (typeof SKIN_BRAND_IDS)[number]

export const DEFAULT_SKIN_BRAND: SkinBrand = 'claude'

export function isSkinBrand(value: unknown): value is SkinBrand {
  return typeof value === 'string' && (SKIN_BRAND_IDS as readonly string[]).includes(value)
}

export type SkinErrorCode =
  | 'avatar-kind-invalid'
  | 'brand-invalid'
  | 'nickname-invalid'
  | 'nickname-too-long'
  | 'avatar-required'
  | 'image-too-large'
  | 'image-invalid'
  | 'background-too-large'
  | 'background-invalid'
  | 'nothing-customized'
  | 'storage-failed'

export interface SkinSnapshot {
  readonly enabled: boolean
  readonly brandingEnabled: boolean
  readonly brand: SkinBrand
  readonly nickname: string
  readonly avatarKind: SkinAvatarKind
  readonly avatarRevision: string
  readonly customAvatarDataUrl: string
  readonly backgroundRevision: string
  readonly customBackgroundDataUrl: string
}

export interface SaveSkinRequest {
  readonly enabled: boolean
  readonly brandingEnabled?: boolean
  readonly brand?: SkinBrand
  readonly nickname: string
  readonly avatarKind: SkinAvatarKind
  readonly customAvatarDataUrl?: string
  readonly customBackgroundDataUrl?: string
  readonly removeBackground?: boolean
}

export interface SkinError {
  readonly code: SkinErrorCode
  readonly message: string
}

export interface SkinResult {
  readonly ok: boolean
  readonly snapshot?: SkinSnapshot
  readonly error?: SkinError
}
