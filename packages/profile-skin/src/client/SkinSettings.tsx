import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent, type ReactElement } from 'react'
import { DEFAULT_SKIN_BRAND, isSkinBrand, type SkinAvatarKind, type SkinBrand, type SkinErrorCode, type SkinSnapshot } from '../types.ts'
import { BrandGlyph } from './BrandSlots.tsx'
import { BRAND_OPTIONS } from './brands.ts'
import { SkinAvatar } from './avatar.tsx'
import type { ProfileSkinClientStore } from './store.ts'
import type { zh } from './locales.ts'
import cssText from './styles.css'

type LocaleKey = keyof typeof zh

interface Draft {
  readonly enabled: boolean
  readonly brandingEnabled: boolean
  readonly brand: SkinBrand
  readonly nickname: string
  readonly avatarKind: SkinAvatarKind
  readonly customAvatarDataUrl: string
  readonly customBackgroundDataUrl: string
}

export interface SkinSettingsProps {
  readonly store: ProfileSkinClientStore
  readonly t: (key: LocaleKey) => string
}

const ERROR_KEYS: Record<SkinErrorCode, LocaleKey> = {
  'avatar-kind-invalid': 'errorAvatarKindInvalid',
  'brand-invalid': 'errorBrandInvalid',
  'nickname-invalid': 'errorNicknameInvalid',
  'nickname-too-long': 'errorNicknameTooLong',
  'avatar-required': 'errorAvatarRequired',
  'image-too-large': 'errorImageTooLarge',
  'image-invalid': 'errorImageInvalid',
  'background-too-large': 'errorBackgroundTooLarge',
  'background-invalid': 'errorBackgroundInvalid',
  'nothing-customized': 'errorNothingCustomized',
  'storage-failed': 'errorStorage',
}

const MAX_AVATAR_DATA_URL = 720_000
const AVATAR_EDGE = 256
const MAX_BACKGROUND_DATA_URL = 2_750_000
const BACKGROUND_EDGE = 1920

function fromSnapshot(snapshot: SkinSnapshot): Draft {
  return {
    enabled: snapshot.enabled,
    brandingEnabled: snapshot.brandingEnabled === true,
    brand: isSkinBrand(snapshot.brand) ? snapshot.brand : DEFAULT_SKIN_BRAND,
    nickname: snapshot.nickname,
    avatarKind: snapshot.avatarKind,
    customAvatarDataUrl: snapshot.customAvatarDataUrl,
    customBackgroundDataUrl: snapshot.customBackgroundDataUrl ?? '',
  }
}

function sameDraft(draft: Draft, snapshot: SkinSnapshot): boolean {
  return draft.enabled === snapshot.enabled
    && draft.brandingEnabled === snapshot.brandingEnabled
    && draft.brand === snapshot.brand
    && draft.nickname === snapshot.nickname
    && draft.avatarKind === snapshot.avatarKind
    && draft.customAvatarDataUrl === snapshot.customAvatarDataUrl
    && draft.customBackgroundDataUrl === snapshot.customBackgroundDataUrl
}

async function resizeAvatar(file: File): Promise<{ readonly ok: true; readonly dataUrl: string } | { readonly ok: false; readonly code: 'image-invalid' | 'image-too-large' }> {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg' && file.type !== 'image/webp') {
    return { ok: false, code: 'image-invalid' }
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return { ok: false, code: 'image-invalid' }
  }
  try {
    if (bitmap.width < 1 || bitmap.height < 1) return { ok: false, code: 'image-invalid' }
    const side = Math.min(bitmap.width, bitmap.height)
    const sx = (bitmap.width - side) / 2
    const sy = (bitmap.height - side) / 2
    const canvas = document.createElement('canvas')
    canvas.width = AVATAR_EDGE
    canvas.height = AVATAR_EDGE
    const context = canvas.getContext('2d')
    if (context === null) return { ok: false, code: 'image-invalid' }
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_EDGE, AVATAR_EDGE)
    const dataUrl = canvas.toDataURL('image/png')
    if (dataUrl.length > MAX_AVATAR_DATA_URL) return { ok: false, code: 'image-too-large' }
    return { ok: true, dataUrl }
  } finally {
    bitmap.close()
  }
}

async function resizeBackground(file: File): Promise<{ readonly ok: true; readonly dataUrl: string } | { readonly ok: false; readonly code: 'background-invalid' | 'background-too-large' }> {
  if (file.type !== 'image/png' && file.type !== 'image/jpeg' && file.type !== 'image/webp') {
    return { ok: false, code: 'background-invalid' }
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return { ok: false, code: 'background-invalid' }
  }
  try {
    if (bitmap.width < 1 || bitmap.height < 1) return { ok: false, code: 'background-invalid' }
    const longest = Math.max(bitmap.width, bitmap.height)
    for (const [quality, edge] of [[0.82, BACKGROUND_EDGE], [0.7, 1600], [0.6, 1280]] as const) {
      const scale = Math.min(1, edge / longest)
      const width = Math.max(1, Math.round(bitmap.width * scale))
      const height = Math.max(1, Math.round(bitmap.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (context === null) return { ok: false, code: 'background-invalid' }
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(bitmap, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/webp', quality)
      if (dataUrl.startsWith('data:image/webp;base64,') && dataUrl.length <= MAX_BACKGROUND_DATA_URL) {
        return { ok: true, dataUrl }
      }
    }
    return { ok: false, code: 'background-too-large' }
  } finally {
    bitmap.close()
  }
}

function SaveSpinner(): ReactElement {
  return (
    <svg className="gps-saveIcon gps-saveSpinner" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.25" fill="none" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.6" />
      <path d="M8 2.75A5.25 5.25 0 0 0 2.75 8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function SaveCheck(): ReactElement {
  return (
    <svg className="gps-saveIcon gps-saveCheck" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.4 6.6 11.5 12.5 5.4" pathLength="1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function SkinSettings({ store, t }: SkinSettingsProps) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const { skin, loading, saving, error, account } = state
  const profile = account.profile
  const [draft, setDraft] = useState<Draft | null>(() => (skin === null ? null : fromSnapshot(skin)))
  const [notice, setNotice] = useState<SkinErrorCode | null>(null)
  const [uploading, setUploading] = useState<'avatar' | 'background' | null>(null)
  const [resetting, setResetting] = useState(false)
  const [saved, setSaved] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const backgroundInput = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (savedTimer.current !== undefined) clearTimeout(savedTimer.current)
    }
  }, [])

  useEffect(() => {
    if (skin !== null && draft === null) setDraft(fromSnapshot(skin))
  }, [skin, draft])

  useEffect(() => {
    if (skin === null && !loading && error === null) void store.load()
  }, [skin, loading, error, store])

  const busy = saving || uploading !== null || resetting

  const edit = (patch: Partial<Draft>) => {
    setNotice(null)
    setSaved(false)
    setDraft(current => (current === null ? current : { ...current, ...patch }))
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (draft === null || skin === null || busy || sameDraft(draft, skin)) return
    setNotice(null)
    setSaved(false)
    const result = await store.save({
      enabled: draft.enabled,
      brandingEnabled: draft.brandingEnabled,
      brand: draft.brand,
      nickname: draft.nickname,
      avatarKind: draft.avatarKind,
      ...(draft.avatarKind === 'custom' && draft.customAvatarDataUrl !== skin.customAvatarDataUrl
        ? { customAvatarDataUrl: draft.customAvatarDataUrl }
        : {}),
      ...(draft.customBackgroundDataUrl === skin.customBackgroundDataUrl
        ? {}
        : draft.customBackgroundDataUrl === ''
          ? { removeBackground: true }
          : { customBackgroundDataUrl: draft.customBackgroundDataUrl }),
    })
    if (!mounted.current) return
    if (result?.ok && result.snapshot) {
      setDraft(fromSnapshot(result.snapshot))
      setSaved(true)
      if (savedTimer.current !== undefined) clearTimeout(savedTimer.current)
      savedTimer.current = setTimeout(() => { if (mounted.current) setSaved(false) }, 1600)
    } else if (result?.error) {
      setNotice(result.error.code)
    }
  }

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined || draft === null) return
    setNotice(null)
    setSaved(false)
    setUploading('avatar')
    const result = await resizeAvatar(file)
    if (!mounted.current) return
    setUploading(null)
    if (result.ok) {
      setDraft({ ...draft, avatarKind: 'custom', customAvatarDataUrl: result.dataUrl })
    } else {
      setNotice(result.code)
    }
  }

  const handleBackgroundFile = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined || draft === null) return
    setNotice(null)
    setSaved(false)
    setUploading('background')
    const result = await resizeBackground(file)
    if (!mounted.current) return
    setUploading(null)
    if (result.ok) {
      setDraft({ ...draft, customBackgroundDataUrl: result.dataUrl, enabled: true })
    } else {
      setNotice(result.code)
    }
  }

  const removeBackground = (): void => {
    if (draft === null) return
    edit({
      customBackgroundDataUrl: '',
      ...(draft.enabled && draft.nickname.trim() === '' && draft.avatarKind === 'official' ? { enabled: false } : {}),
    })
  }

  const handleReset = async (): Promise<void> => {
    if (skin === null || busy) return
    setNotice(null)
    setSaved(false)
    setResetting(true)
    const result = await store.reset()
    if (!mounted.current) return
    setResetting(false)
    if (result?.ok && result.snapshot) {
      setDraft(fromSnapshot(result.snapshot))
    } else if (result?.error) {
      setNotice(result.error.code)
    }
  }

  if (skin === null) {
    return (
      <>
        <style>{cssText}</style>
        <div className="gps-page" aria-busy={loading}>
          {!loading && error !== null && (
            <div className="gps-alert" role="alert">
              <span>{t(ERROR_KEYS[error.code])}</span>
              <button type="button" className="gps-button" onClick={() => { void store.load() }}>{t('retry')}</button>
            </div>
          )}
        </div>
      </>
    )
  }

  if (draft === null) return null

  const dirty = !sameDraft(draft, skin)
  const canSave = dirty && !busy
  const canReset = !busy && (dirty || skin.enabled || skin.brandingEnabled || skin.nickname !== '' || skin.customAvatarDataUrl !== '' || skin.customBackgroundDataUrl !== '')
  const saveState = saved ? 'saved' : saving && !resetting ? 'saving' : 'idle'
  const saveLabel = t(saveState === 'saved' ? 'saved' : saveState === 'saving' ? 'saving' : 'save')
  const previewSkin = {
    avatarKind: draft.avatarKind,
    customAvatarDataUrl: draft.customAvatarDataUrl,
  }

  return (
    <>
      <style>{cssText}</style>
      <div className="gps-page">
        <form className="gps-form" aria-busy={busy} onSubmit={(event) => { void handleSave(event) }}>
          <div className="gps-card">
            <button
              type="button"
              className="gps-avatarButton"
              aria-label={t('changeAvatar')}
              title={t('changeAvatar')}
              disabled={busy}
              onClick={() => { fileInput.current?.click() }}
            >
              <SkinAvatar skin={previewSkin} profile={profile} size={56} />
              <span className="gps-avatarPlus" aria-hidden="true">+</span>
            </button>
            <input
              ref={fileInput}
              className="gps-fileInput"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              tabIndex={-1}
              onChange={(event) => { void handleFile(event) }}
            />
            <input
              className="gps-nameInput"
              type="text"
              value={draft.nickname}
              placeholder={t('nickname')}
              aria-label={t('nickname')}
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              onChange={(event) => { edit({ nickname: event.target.value }) }}
            />
            <div className="gps-enable">
              <span className="gps-enableLabel">{t('enable')}</span>
              <button
                type="button"
                role="switch"
                aria-checked={draft.enabled}
                aria-label={t('enable')}
                className="gps-switch"
                disabled={busy}
                onClick={() => { edit({ enabled: !draft.enabled }) }}
              >
                <span className="gps-switchThumb" aria-hidden="true" />
              </button>
            </div>
          </div>
          {notice !== null && <div className="gps-alert" role="alert">{t(ERROR_KEYS[notice])}</div>}
          <section className="gps-branding" aria-labelledby="gps-branding-title">
            <div className="gps-brandingHead">
              <h3 className="gps-brandingTitle" id="gps-branding-title">{t('branding')}</h3>
              <div className="gps-enable">
                <span className="gps-enableLabel">{t('enable')}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.brandingEnabled}
                  aria-label={t('brandingEnable')}
                  className="gps-switch"
                  disabled={busy}
                  onClick={() => { edit({ brandingEnabled: !draft.brandingEnabled }) }}
                >
                  <span className="gps-switchThumb" aria-hidden="true" />
                </button>
              </div>
            </div>
            <fieldset className="gps-brandList" disabled={busy || !draft.brandingEnabled}>
              <legend className="gps-srOnly">{t('brand')}</legend>
              <div className="gps-brandGrid">
                {BRAND_OPTIONS.map(option => {
                  const selected = draft.brand === option.id
                  return (
                    <label key={option.id} className={`gps-brandOption${selected ? ' gps-brandOptionActive' : ''}`}>
                      <input
                        className="gps-brandRadio"
                        type="radio"
                        name="gps-brand"
                        value={option.id}
                        checked={selected}
                        onChange={() => { edit({ brand: option.id }) }}
                      />
                      <BrandGlyph brand={option.id} size={18} />
                      <span className="gps-brandOptionLabel">{option.label}</span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </section>
          <section className="gps-wallpaper" aria-labelledby="gps-wallpaper-title">
            <div className="gps-wallpaperHead">
              <h3 className="gps-wallpaperLabel" id="gps-wallpaper-title">{t('background')}</h3>
              {draft.customBackgroundDataUrl !== '' && (
                <button
                  type="button"
                  className="gps-wallpaperAction"
                  aria-label={t('removeBackground')}
                  title={t('removeBackground')}
                  disabled={busy}
                  onClick={removeBackground}
                >
                  {t('remove')}
                </button>
              )}
            </div>
            {draft.customBackgroundDataUrl === ''
              ? (
                  <button
                    type="button"
                    className="gps-wallpaperAdd"
                    disabled={busy}
                    onClick={() => { backgroundInput.current?.click() }}
                  >
                    <span className="gps-wallpaperPlus" aria-hidden="true">+</span>
                    {t('addBackground')}
                  </button>
                )
              : (
                  <button
                    type="button"
                    className="gps-wallpaperPreview"
                    aria-label={t('changeBackground')}
                    title={t('changeBackground')}
                    disabled={busy}
                    onClick={() => { backgroundInput.current?.click() }}
                  >
                    <img src={draft.customBackgroundDataUrl} alt="" />
                    <span className="gps-wallpaperChange" aria-hidden="true">{t('change')}</span>
                  </button>
                )}
            <input
              ref={backgroundInput}
              className="gps-fileInput"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              tabIndex={-1}
              onChange={(event) => { void handleBackgroundFile(event) }}
            />
          </section>
          <div className="gps-actions">
            <div className="gps-actionsEnd">
              <button
                type="button"
                className="gps-button gps-quiet"
                disabled={!canReset}
                onClick={() => { void handleReset() }}
              >
                {resetting ? t('resetting') : t('reset')}
              </button>
              <button
                type="submit"
                className="gps-button gps-primary gps-saveButton"
                data-state={saveState}
                aria-label={saveLabel}
                aria-busy={saveState === 'saving'}
                disabled={!canSave && saveState !== 'saved'}
              >
                <span className="gps-saveState" data-state="idle" aria-hidden="true">{t('save')}</span>
                <span className="gps-saveState" data-state="saving" aria-hidden="true">
                  <SaveSpinner />
                  {t('saving')}
                </span>
                <span className="gps-saveState" data-state="saved" aria-hidden="true">
                  <SaveCheck />
                  {t('saved')}
                </span>
              </button>
              <span className="gps-srOnly" role="status">{saveState === 'idle' ? '' : saveLabel}</span>
            </div>
          </div>
        </form>
      </div>
    </>
  )
}
