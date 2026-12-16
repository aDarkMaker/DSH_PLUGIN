import { useEffect, useState } from 'react'
import type { AccountProfileDisplay } from './store.ts'
import type { SkinAvatarKind } from '../types.ts'

export interface AvatarSelection {
  readonly avatarKind: SkinAvatarKind
  readonly customAvatarDataUrl: string
  readonly avatarRevision?: string
}

function UserGlyph({ size }: { size: number }) {
  return (
    <span className="gps-avatar gps-avatarGlyph" style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width={size} height={size} focusable="false" aria-hidden="true">
        <circle cx="32" cy="24" r="10" fill="currentColor" />
        <path d="M14 55c2-11 8-16 18-16s16 5 18 16Z" fill="currentColor" />
      </svg>
    </span>
  )
}

export function SkinAvatar({ skin, profile, size = 24 }: {
  skin: AvatarSelection
  profile: AccountProfileDisplay | null
  size?: number
}) {
  const [failedSource, setFailedSource] = useState('')
  const source = skin.avatarKind === 'custom' && skin.customAvatarDataUrl !== ''
    ? skin.customAvatarDataUrl
    : skin.avatarKind === 'official' && profile?.avatarUrl ? profile.avatarUrl : ''
  const sourceKey = `${skin.avatarRevision ?? ''}\u0000${source}`
  useEffect(() => {
    setFailedSource('')
  }, [sourceKey])

  if (source !== '' && failedSource !== source) {
    return (
      <span className="gps-avatar" style={{ width: size, height: size }}>
        <img
          src={source}
          width={size}
          height={size}
          alt=""
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => { setFailedSource(source) }}
        />
      </span>
    )
  }
  return <UserGlyph size={size} />
}
