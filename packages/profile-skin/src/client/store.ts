import type { SaveSkinRequest, SkinError, SkinResult, SkinSnapshot } from '../types.ts'

export interface SkinApi {
  getSkin(): Promise<SkinResult>
  saveSkin(request: SaveSkinRequest): Promise<SkinResult>
  resetSkin(): Promise<SkinResult>
}

export interface AccountProfileDisplay {
  readonly name: string | null
  readonly contact: string | null
  readonly avatarUrl?: string | null
}

export type ProfileStatus = 'idle' | 'loading' | 'ready' | 'failed'

export interface AccountDisplay {
  readonly signedIn: boolean
  readonly failed: boolean
  readonly profileStatus: ProfileStatus
  readonly profile: AccountProfileDisplay | null
}

export interface ProfileSkinClientState {
  readonly skin: SkinSnapshot | null
  readonly loading: boolean
  readonly saving: boolean
  readonly error: SkinError | null
  readonly account: AccountDisplay
}

export interface ProfileSkinClientStore {
  subscribe(listener: () => void): () => void
  getSnapshot(): ProfileSkinClientState
  load(): Promise<void>
  save(request: SaveSkinRequest): Promise<SkinResult | null>
  reset(): Promise<SkinResult | null>
  setAccount(account: AccountDisplay): void
  dispose(): void
}

const EMPTY_ACCOUNT: AccountDisplay = {
  signedIn: false,
  failed: false,
  profileStatus: 'idle',
  profile: null,
}

function storageFailure(message: string): SkinError {
  return { code: 'storage-failed', message }
}

function sameAccount(left: AccountDisplay, right: AccountDisplay): boolean {
  const a = left.profile
  const b = right.profile
  return left.signedIn === right.signedIn
    && left.failed === right.failed
    && left.profileStatus === right.profileStatus
    && a?.name === b?.name
    && a?.contact === b?.contact
    && a?.avatarUrl === b?.avatarUrl
}

export function createProfileSkinStore(api: SkinApi): ProfileSkinClientStore {
  let state: ProfileSkinClientState = {
    skin: null,
    loading: false,
    saving: false,
    error: null,
    account: EMPTY_ACCOUNT,
  }
  let active = true
  const listeners = new Set<() => void>()

  const publish = (next: ProfileSkinClientState) => {
    if (!active) return
    state = next
    for (const listener of listeners) listener()
  }

  const setWorking = (patch: Partial<ProfileSkinClientState>) => {
    publish({ ...state, ...patch })
  }

  const resultFailure = (result: SkinResult, fallback: string): SkinError => result.error ?? storageFailure(fallback)

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot() {
      return state
    },
    async load() {
      if (state.loading || state.saving) return
      setWorking({ loading: true, error: null })
      let result: SkinResult
      try {
        result = await api.getSkin()
      } catch (error) {
        result = { ok: false, error: storageFailure(error instanceof Error ? error.message : 'Profile skin could not be read.') }
      }
      if (!active) return
      if (result.ok && result.snapshot) setWorking({ skin: result.snapshot, loading: false, error: null })
      else setWorking({ loading: false, error: resultFailure(result, 'Profile skin could not be read.') })
    },
    async save(request) {
      if (state.saving) return null
      setWorking({ saving: true, error: null })
      let result: SkinResult
      try {
        result = await api.saveSkin(request)
      } catch (error) {
        result = { ok: false, error: storageFailure(error instanceof Error ? error.message : 'Profile skin could not be saved.') }
      }
      if (!active) return result
      if (result.ok && result.snapshot) setWorking({ skin: result.snapshot, saving: false, error: null })
      else setWorking({ saving: false, error: resultFailure(result, 'Profile skin could not be saved.') })
      return result
    },
    async reset() {
      if (state.saving) return null
      setWorking({ saving: true, error: null })
      let result: SkinResult
      try {
        result = await api.resetSkin()
      } catch (error) {
        result = { ok: false, error: storageFailure(error instanceof Error ? error.message : 'Profile skin could not be reset.') }
      }
      if (!active) return result
      if (result.ok && result.snapshot) setWorking({ skin: result.snapshot, saving: false, error: null })
      else setWorking({ saving: false, error: resultFailure(result, 'Profile skin could not be reset.') })
      return result
    },
    setAccount(account) {
      if (!active || sameAccount(state.account, account)) return
      setWorking({ account })
    },
    dispose() {
      active = false
      listeners.clear()
    },
  }
}
