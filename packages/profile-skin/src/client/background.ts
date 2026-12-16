import type { SkinSnapshot } from '../types.ts'
import type { ProfileSkinClientStore } from './store.ts'

interface TokenModes {
  readonly light: string
  readonly dark: string
}

export interface BackgroundThemeService {
  overrideTokens(source: string, tokens: Record<string, TokenModes>): () => void
}

const BACKGROUND_CLASS = 'gps-has-background'
const BACKGROUND_LAYER_CLASS = 'gps-background-layer'
const BACKGROUND_SOURCE = 'profile-skin:background'

const BACKGROUND_CSS = `
body.${BACKGROUND_CLASS} {
  background-color: transparent !important;
}
.${BACKGROUND_LAYER_CLASS} {
  position: fixed;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}
.${BACKGROUND_LAYER_CLASS}[hidden] {
  display: none;
}
.${BACKGROUND_LAYER_CLASS} > img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center;
}
.${BACKGROUND_LAYER_CLASS}::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgb(255 255 255 / 0.76);
}
body[data-ds-dark-theme] .${BACKGROUND_LAYER_CLASS}::after {
  background: rgb(14 16 20 / 0.8);
}
`

const BACKGROUND_TOKENS: Record<string, TokenModes> = {
  '--dsw-alias-bg-base': { light: 'transparent', dark: 'transparent' },
  '--dsw-specific-sidebar-fill': {
    light: 'color-mix(in srgb, var(--dsw-static-neutral-bluish-50) 72%, transparent)',
    dark: 'color-mix(in srgb, var(--dsw-static-neutral-bluish-900) 72%, transparent)',
  },
}

export function backgroundImageOf(skin: SkinSnapshot | null): string {
  return skin?.enabled === true ? skin.customBackgroundDataUrl : ''
}

export function installProfileBackground(theme: BackgroundThemeService, store: ProfileSkinClientStore): () => void {
  const style = document.createElement('style')
  style.dataset.profileSkinBackground = ''
  style.textContent = BACKGROUND_CSS
  document.head.append(style)
  const body = document.body
  const layer = document.createElement('div')
  layer.className = BACKGROUND_LAYER_CLASS
  layer.setAttribute('aria-hidden', 'true')
  layer.hidden = true
  const image = document.createElement('img')
  image.alt = ''
  image.draggable = false
  layer.append(image)
  body.prepend(layer)
  let applied = ''
  let removeTokens: (() => void) | undefined

  const sync = (): void => {
    const next = backgroundImageOf(store.getSnapshot().skin)
    if (next === applied) return
    applied = next
    if (next === '') {
      body.classList.remove(BACKGROUND_CLASS)
      layer.hidden = true
      image.removeAttribute('src')
      removeTokens?.()
      removeTokens = undefined
      return
    }
    image.src = next
    layer.hidden = false
    body.classList.add(BACKGROUND_CLASS)
    removeTokens ??= theme.overrideTokens(BACKGROUND_SOURCE, BACKGROUND_TOKENS)
  }

  const unsubscribe = store.subscribe(sync)
  sync()
  return () => {
    unsubscribe()
    removeTokens?.()
    body.classList.remove(BACKGROUND_CLASS)
    layer.remove()
    style.remove()
  }
}
