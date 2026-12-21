import { useEffect, useState, type CSSProperties, type ReactElement } from 'react'
import type { SkinSnapshot } from '../../../profile-skin/src/types.ts'

export interface ProfileSkinService {
  readSkin(): Promise<unknown>
}

function snapshotOf(response: unknown): SkinSnapshot | null {
  if (typeof response !== 'object' || response === null) return null
  const envelope = response as { readonly ok?: unknown; readonly value?: unknown; readonly snapshot?: unknown }
  if (envelope.ok === false) return null
  const result = 'value' in envelope ? envelope.value : envelope
  if (typeof result !== 'object' || result === null) return null
  const candidate = result as { readonly ok?: unknown; readonly snapshot?: unknown }
  return candidate.ok === true && typeof candidate.snapshot === 'object' && candidate.snapshot !== null
    ? candidate.snapshot as SkinSnapshot
    : null
}

export interface ProfileRemote {
  readonly profileSkin?: ProfileSkinService
}

export function useProfileSkin(remote: ProfileRemote | undefined): SkinSnapshot | null {
  const [snapshot, setSnapshot] = useState<SkinSnapshot | null>(null)
  useEffect(() => {
    if (remote === undefined) return
    let cancelled = false
    let retry: number | undefined
    let attempts = 0
    const load = (): void => {
      const service = remote.profileSkin
      if (service === undefined) {
        if (attempts < 20) {
          attempts += 1
          retry = window.setTimeout(load, 250)
        }
        return
      }
      void service.readSkin().then(result => {
        if (!cancelled) setSnapshot(snapshotOf(result))
      }, () => {
        if (!cancelled) setSnapshot(null)
      })
    }
    load()
    window.addEventListener('focus', load)
    return () => {
      cancelled = true
      if (retry !== undefined) window.clearTimeout(retry)
      window.removeEventListener('focus', load)
    }
  }, [remote])
  return snapshot
}

export function profileBackgroundStyle(skin: SkinSnapshot | null): CSSProperties | undefined {
  if (skin === null || !skin.enabled || skin.customBackgroundDataUrl === '') return undefined
  return { '--gps-ide-profile-background': `url("${skin.customBackgroundDataUrl}")` } as CSSProperties
}

export function ProfileChip({ skin, label }: { readonly skin: SkinSnapshot; readonly label: string }): ReactElement | null {
  if (!skin.enabled) return null
  const name = skin.nickname !== '' ? skin.nickname : label
  const avatar = skin.avatarKind === 'custom' && skin.customAvatarDataUrl !== '' ? skin.customAvatarDataUrl : ''
  const openSettings = (): void => {
    const trigger = document.querySelector<HTMLButtonElement>('.gps-launcherTrigger')
    trigger?.click()
  }
  return (
    <button
      type="button"
      className="gps-ide-profileChip"
      title={`${name} — ${label}`}
      aria-label={`${name} — ${label}`}
      onClick={openSettings}
    >
      <span className="gps-ide-profileAvatar" aria-hidden="true">
        {avatar !== ''
          ? <img src={avatar} width={24} height={24} alt="" draggable={false} />
          : <span>{name.slice(0, 1).toUpperCase()}</span>}
      </span>
      <span className="gps-ide-profileName">{name}</span>
    </button>
  )
}
