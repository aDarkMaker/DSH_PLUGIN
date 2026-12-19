import { describe, expect, test } from 'bun:test'
import { DEFAULT_SKIN_BRAND, SKIN_BRAND_IDS, type SaveSkinRequest, type SkinResult, type SkinSnapshot } from '../src/types.ts'
import { BRAND_OPTIONS } from '../src/client/brands.ts'
import { createProfileSkinStore, type SkinApi } from '../src/client/store.ts'
import type { AccountDisplay } from '../src/client/store.ts'

const initial: SkinSnapshot = {
  enabled: false,
  brandingEnabled: false,
  brand: 'claude',
  nickname: '',
  avatarKind: 'official',
  avatarRevision: '',
  customAvatarDataUrl: '',
  backgroundRevision: '',
  customBackgroundDataUrl: '',
}

const enabled: SkinSnapshot = {
  ...initial,
  enabled: true,
  nickname: '小橙',
  avatarKind: 'custom',
  customAvatarDataUrl: 'data:image/png;base64,AAAA',
}

const account: AccountDisplay = {
  signedIn: true,
  failed: false,
  profileStatus: 'ready',
  profile: { name: 'Tester', contact: null, avatarUrl: null },
}

function fakeApi(overrides: Partial<SkinApi> = {}): SkinApi & { readonly saved: SaveSkinRequest[] } {
  const saved: SaveSkinRequest[] = []
  return {
    saved,
    async getSkin(): Promise<SkinResult> { return { ok: true, snapshot: initial } },
    async saveSkin(request): Promise<SkinResult> {
      saved.push(request)
      return { ok: true, snapshot: enabled }
    },
    async resetSkin(): Promise<SkinResult> { return { ok: true, snapshot: initial } },
    ...overrides,
  }
}

describe('profile skin client store', () => {
  test('offers every supported brand once, with Claude first and as the default', () => {
    expect(BRAND_OPTIONS.map(option => option.id)).toEqual([...SKIN_BRAND_IDS])
    expect(BRAND_OPTIONS[0]?.id).toBe(DEFAULT_SKIN_BRAND)
    expect(BRAND_OPTIONS.every(option => option.label.trim().length > 0)).toBe(true)
  })

  test('loads, saves and resets snapshots while notifying subscribers', async () => {
    const api = fakeApi()
    const store = createProfileSkinStore(api)
    let notifications = 0
    const off = store.subscribe(() => { notifications += 1 })
    await store.load()
    expect(store.getSnapshot().skin).toEqual(initial)
    await store.save({ enabled: true, nickname: '小橙', avatarKind: 'custom', customAvatarDataUrl: enabled.customAvatarDataUrl })
    expect(store.getSnapshot().skin).toEqual(enabled)
    expect(api.saved).toHaveLength(1)
    await store.reset()
    expect(store.getSnapshot().skin).toEqual(initial)
    expect(notifications).toBeGreaterThanOrEqual(4)
    off()
    store.dispose()
  })

  test('keeps the previous snapshot and records an error when a save fails', async () => {
    const api = fakeApi({
      async saveSkin(): Promise<SkinResult> {
        return { ok: false, error: { code: 'storage-failed', message: 'disk unavailable' } }
      },
    })
    const store = createProfileSkinStore(api)
    await store.load()
    const result = await store.save({ enabled: true, nickname: '', avatarKind: 'official' })
    expect(result?.ok).toBe(false)
    expect(store.getSnapshot().skin).toEqual(initial)
    expect(store.getSnapshot().error?.code).toBe('storage-failed')
    expect(store.getSnapshot().saving).toBe(false)
  })

  test('coalesces identical account snapshots', async () => {
    const store = createProfileSkinStore(fakeApi())
    let notifications = 0
    const off = store.subscribe(() => { notifications += 1 })
    store.setAccount(account)
    store.setAccount({ ...account, profile: { ...account.profile! } })
    expect(notifications).toBe(1)
    store.setAccount({ ...account, profileStatus: 'loading', profile: null })
    expect(notifications).toBe(2)
    expect(store.getSnapshot().account.signedIn).toBe(true)
    off()
  })
})
