import { useSyncExternalStore } from 'react'
import { SkinAvatar } from './avatar.tsx'
import type { ProfileSkinClientStore } from './store.ts'
import type { zh } from './locales.ts'
import cssText from './styles.css'

export interface SkinLauncherProps {
  readonly wide: boolean
  readonly settingsOpen: boolean
  readonly settingsShortcut?: { readonly keys: readonly string[]; readonly aria?: string }
  readonly openSettings: (sectionId?: string) => void
  readonly openOnboarding: (id: string) => void
  readonly store: ProfileSkinClientStore
  readonly t: (key: keyof typeof zh) => string
}

export const PROFILE_SKIN_SECTION = 'profile-skin'

export function SkinLauncher({ wide, settingsShortcut, openSettings, store, t }: SkinLauncherProps) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const skin = state.skin
  const profile = state.account.profile
  if (skin === null || !skin.enabled) return null
  const displayName = skin.nickname !== '' ? skin.nickname : profile?.name ?? profile?.contact ?? t('launcherSignedIn')
  const label = `${displayName} — ${t('launcherOpenSettings')}`
  const title = settingsShortcut === undefined ? label : `${label} (${settingsShortcut.keys.join('+')})`
  return (
    <>
      <style>{cssText}</style>
      <div className="gps-launcherRoot" data-inset={wide ? 'true' : 'false'}>
        <button
          type="button"
          className="gps-launcherTrigger"
          data-wide={wide ? 'true' : 'false'}
          aria-label={label}
          aria-haspopup="dialog"
          title={title}
          onClick={() => { openSettings(PROFILE_SKIN_SECTION) }}
        >
          <span className="gps-launcherAvatar">
            <SkinAvatar skin={skin} profile={profile} size={24} />
          </span>
          {wide && <span className="gps-launcherLabel">{displayName}</span>}
        </button>
      </div>
    </>
  )
}
