import type { ReactNode } from 'react'
import remote from '@adarkmaker/dsh-plugin-profile-skin/remote'
import type { SaveSkinRequest, SkinResult } from '../types.ts'
import { en, NS, zh } from './locales.ts'
import { createProfileSkinStore, type AccountDisplay, type AccountProfileDisplay, type ProfileStatus, type SkinApi } from './store.ts'
import { installProfileBackground, type BackgroundThemeService } from './background.ts'
import { SkinSettings } from './SkinSettings.tsx'
import { PROFILE_SKIN_SECTION, SkinLauncher } from './SkinLauncher.tsx'
import { SidebarBrandMark, SidebarBrandName } from './BrandSlots.tsx'

type RemoteResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown }

interface ProfileSkinRemote {
  readSkin(): Promise<RemoteResult<SkinResult>>
  writeSkin(request: SaveSkinRequest): Promise<RemoteResult<SkinResult>>
  clearSkin(): Promise<RemoteResult<SkinResult>>
}

interface AccountProfileValue {
  readonly name: string | null
  readonly contact: string | null
  readonly avatarUrl?: string | null
}

type AccountProfileResult = { readonly status: 'ready'; readonly value: AccountProfileValue } | { readonly status: 'failed' }

interface RemoteService {
  $mount(contribution: unknown): Promise<unknown>
  profileSkin: ProfileSkinRemote
  account: {
    getProfile(metadata: unknown): Promise<RemoteResult<AccountProfileResult>>
  }
}

interface SlotsService {
  inject(name: string, install: () => unknown): unknown
  register(options: Record<string, unknown> & { name: string }, component: (props: any) => ReactNode): () => void
}

interface LocaleService {
  register(namespace: string, dictionaries: { zh: Record<string, string>; en: Record<string, string> }): () => void
  bind(namespace: string): (key: string) => string
  getSnapshot(): { readonly active: string }
}

interface AccountUiSnapshot {
  readonly view?: { readonly status: 'signed-out' | 'credential-stored' }
  readonly failed: boolean
}

interface AccountUiService {
  getSnapshot(): AccountUiSnapshot
  clientMetadata(locale: string): unknown
}

interface ClientScope {
  slots: SlotsService
  locale: LocaleService
  remote: RemoteService
  accountUi: AccountUiService
  theme: BackgroundThemeService
  effect(work: () => (() => void) | void, label?: string): void
  on(event: string, listener: (...args: unknown[]) => void): () => void
  inject(dependencies: string[], callback: (scope: ClientScope) => void): unknown
}

type ClientContext = ClientScope

export const inject = ['slots', 'locale', 'remote']

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'object' && error !== null && 'message' in error && typeof (error as { message?: unknown }).message === 'string'
    ? (error as { message: string }).message
    : String(error)
}

function createSkinApi(service: ProfileSkinRemote): SkinApi {
  const call = async (invoke: () => Promise<RemoteResult<SkinResult>>): Promise<SkinResult> => {
    try {
      const result = await invoke()
      if (result.ok) return result.value
      return { ok: false, error: { code: 'storage-failed', message: messageOf(result.error) } }
    } catch (error) {
      return { ok: false, error: { code: 'storage-failed', message: messageOf(error) } }
    }
  }
  return {
    getSkin: () => call(() => service.readSkin()),
    saveSkin: (request) => call(() => service.writeSkin(request)),
    resetSkin: () => call(() => service.clearSkin()),
  }
}

function asProfile(value: AccountProfileValue): AccountProfileDisplay {
  return {
    name: typeof value.name === 'string' ? value.name : null,
    contact: typeof value.contact === 'string' ? value.contact : null,
    avatarUrl: typeof value.avatarUrl === 'string' ? value.avatarUrl : null,
  }
}

export async function apply(ctx: ClientContext): Promise<void> {
  await ctx.remote.$mount(remote)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'profile-skin: dictionaries')
  ctx.inject(['remote.profileSkin'], (scope) => {
    const store = createProfileSkinStore(createSkinApi(scope.remote.profileSkin))
    const translate = scope.locale.bind(NS)
    scope.effect(() => {
      void store.load()
      return () => { store.dispose() }
    }, 'profile-skin: local state')
    scope.slots.inject('settings.section', () => scope.slots.register({
      name: 'settings.section',
      id: PROFILE_SKIN_SECTION,
      order: 30,
      label: () => translate('nav'),
      locale: NS,
      inject: () => ({ store }),
    }, SkinSettings))

    scope.slots.inject('sidebar.brand.mark', () => scope.slots.inject('sidebar.brand.name', () => {
      let disposeBrand: (() => void) | undefined
      const syncBrand = () => {
        const enabled = store.getSnapshot().skin?.brandingEnabled === true
        if (enabled && disposeBrand === undefined) {
          const removeMark = scope.slots.register({
            name: 'sidebar.brand.mark',
            priority: -100,
            inject: () => ({ store }),
          }, SidebarBrandMark)
          const removeName = scope.slots.register({
            name: 'sidebar.brand.name',
            priority: -100,
            inject: () => ({ store }),
          }, SidebarBrandName)
          disposeBrand = () => {
            removeName()
            removeMark()
          }
        } else if (!enabled && disposeBrand !== undefined) {
          disposeBrand()
          disposeBrand = undefined
        }
      }
      const off = store.subscribe(syncBrand)
      syncBrand()
      return () => {
        off()
        disposeBrand?.()
        disposeBrand = undefined
      }
    }))

    scope.inject(['theme'], (themeScope) => {
      themeScope.effect(() => installProfileBackground(themeScope.theme, store), 'profile-skin: background')
    })

    scope.inject(['accountUi', 'remote.account'], (accountScope) => {
      const accountUi = accountScope.accountUi
      let signedIn = false
      let failed = false
      let profile: AccountProfileDisplay | null = null
      let profileStatus: ProfileStatus = 'idle'
      let epoch = 0

      const publish = () => {
        const account: AccountDisplay = { signedIn, failed, profileStatus, profile }
        store.setAccount(account)
      }

      const startProfileRead = () => {
        const token = ++epoch
        profile = null
        profileStatus = 'loading'
        publish()
        let metadata: unknown
        try {
          metadata = accountUi.clientMetadata(accountScope.locale.getSnapshot().active)
        } catch {
          if (token === epoch) {
            profileStatus = 'failed'
            publish()
          }
          return
        }
        void accountScope.remote.account.getProfile(metadata).then((result) => {
          if (token !== epoch) return
          if (result.ok && result.value?.status === 'ready') {
            profile = asProfile(result.value.value)
            profileStatus = 'ready'
          } else {
            profile = null
            profileStatus = 'failed'
          }
          publish()
        }, () => {
          if (token !== epoch) return
          profile = null
          profileStatus = 'failed'
          publish()
        })
      }

      const synchronize = (reload: boolean) => {
        const snapshot = accountUi.getSnapshot()
        const nextSignedIn = snapshot.view?.status === 'credential-stored' && !snapshot.failed
        failed = snapshot.failed
        if (!nextSignedIn) {
          epoch += 1
          signedIn = false
          profile = null
          profileStatus = 'idle'
          publish()
          return
        }
        const changed = !signedIn || reload
        signedIn = true
        if (changed) startProfileRead()
        else publish()
      }

      accountScope.effect(() => accountScope.on('account-ui/change', (...args: unknown[]) => {
        synchronize(args[1] === true)
      }), 'profile-skin: account changes')
      accountScope.effect(() => accountScope.on('account-ui/refresh', () => {
        synchronize(true)
      }), 'profile-skin: account refresh')
      synchronize(true)

      accountScope.slots.inject('settings.launcher', () => {
        let unregister: (() => void) | undefined
        const update = () => {
          const state = store.getSnapshot()
          const eligible = state.skin?.enabled === true
            && (state.skin.nickname !== '' || state.skin.avatarKind === 'custom')
            && state.account.signedIn
            && !state.account.failed
            && state.account.profileStatus === 'ready'
          if (eligible) {
            unregister ??= accountScope.slots.register({
              name: 'settings.launcher',
              priority: -1,
              locale: NS,
              inject: () => ({ store }),
            }, SkinLauncher)
          } else if (unregister !== undefined) {
            unregister()
            unregister = undefined
          }
        }
        const off = store.subscribe(update)
        update()
        return () => {
          off()
          unregister?.()
          unregister = undefined
        }
      })
    })
  })
}
