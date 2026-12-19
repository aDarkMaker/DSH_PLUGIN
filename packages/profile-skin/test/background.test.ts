import { describe, expect, test } from 'bun:test'
import { Window } from 'happy-dom'
import type { SkinSnapshot } from '../src/types.ts'
import { backgroundImageOf, installProfileBackground, type BackgroundThemeService } from '../src/client/background.ts'

const snapshot: SkinSnapshot = {
  enabled: true,
  brandingEnabled: false,
  brand: 'claude',
  nickname: '',
  avatarKind: 'official',
  avatarRevision: '',
  customAvatarDataUrl: '',
  backgroundRevision: 'background-test.webp',
  customBackgroundDataUrl: 'data:image/webp;base64,AAAA',
}

describe('profile background gate', () => {
  test('applies the image only while the skin is enabled', () => {
    expect(backgroundImageOf(null)).toBe('')
    expect(backgroundImageOf(snapshot)).toBe(snapshot.customBackgroundDataUrl)
    expect(backgroundImageOf({ ...snapshot, enabled: false })).toBe('')
    expect(backgroundImageOf({ ...snapshot, customBackgroundDataUrl: '' })).toBe('')
  })

  test('installs and removes the app background with its theme layer', async () => {
    const window = new Window({ url: 'http://localhost/' })
    const originalDocument = globalThis.document
    const originalWindow = globalThis.window
    globalThis.document = window.document as unknown as Document
    globalThis.window = window as unknown as Window & typeof globalThis
    try {
      let skin: SkinSnapshot = snapshot
      const listeners = new Set<() => void>()
      const store = {
        subscribe(listener: () => void) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        getSnapshot: () => ({ skin }) as never,
      }
      let removed = 0
      let tokens: Record<string, { light: string; dark: string }> = {}
      const theme: BackgroundThemeService = {
        overrideTokens(_source, values) {
          tokens = values
          return () => { removed += 1 }
        },
      }
      const dispose = installProfileBackground(theme, store as never)
      const body = window.document.body
      expect(body.classList.contains('gps-has-background')).toBe(true)
      expect(body.querySelectorAll('.gps-background-layer')).toHaveLength(1)
      expect(body.querySelectorAll('.gps-background-layer img')).toHaveLength(1)
      expect(body.querySelector('.gps-background-layer img')?.getAttribute('src')).toBe(snapshot.customBackgroundDataUrl)
      expect(body.querySelector<HTMLElement>('.gps-background-layer')?.hidden).toBe(false)
      expect(window.document.head.querySelector('style[data-profile-skin-background]')).not.toBeNull()
      expect(tokens['--dsw-alias-bg-base']).toEqual({ light: 'transparent', dark: 'transparent' })
      expect(tokens['--dsw-specific-sidebar-fill']?.light).toContain('72%')
      skin = { ...snapshot, enabled: false }
      for (const listener of listeners) listener()
      expect(body.classList.contains('gps-has-background')).toBe(false)
      expect(body.querySelector<HTMLElement>('.gps-background-layer')?.hidden).toBe(true)
      expect(body.querySelector('.gps-background-layer img')?.getAttribute('src')).toBeNull()
      expect(removed).toBe(1)
      skin = snapshot
      for (const listener of listeners) listener()
      expect(body.classList.contains('gps-has-background')).toBe(true)
      dispose()
      expect(body.classList.contains('gps-has-background')).toBe(false)
      expect(removed).toBe(2)
      expect(body.querySelectorAll('.gps-background-layer')).toHaveLength(0)
      expect(window.document.head.querySelector('style[data-profile-skin-background]')).toBeNull()
    } finally {
      globalThis.document = originalDocument
      globalThis.window = originalWindow
      await window.happyDOM.close()
    }
  })
})
