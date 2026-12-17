import type { ReactNode } from 'react'
import { createBrowserDesignHost } from './browser-host.tsx'
import { DesignChatBridge } from './chat-bridge.tsx'
import { NS, en, zh } from './locales.ts'

interface SlotEntry {
  readonly component: unknown
  readonly children?: Readonly<Record<string, unknown>>
  readonly inject?: (...args: never[]) => Record<string, unknown>
  readonly options?: { readonly key?: string; readonly priority?: number }
  readonly store?: unknown
  readonly locale?: string
}

interface SlotsService {
  inject(name: string, install: () => unknown): unknown
  register(
    options: Record<string, unknown> & { readonly name: string },
    component: (props: any) => ReactNode,
  ): () => void
  entries(name: string): readonly SlotEntry[]
}

interface LocaleService {
  register(namespace: string, dictionaries: { zh: Record<string, string>; en: Record<string, string> }): () => void
  bind(namespace: string): (key: string) => string
}

interface ClientContext {
  slots: SlotsService
  locale: LocaleService
  effect(work: () => unknown, label?: string): void
}

export const inject = ['slots', 'locale']

const BROWSER_SLOT_KEY = '@deepseek-ai/dsh-client-ui-sidebar-browser'
const BROWSER_LOCALE = 'sidebarBrowser'

export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'design-mode: dictionaries')

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => {
    let installed: (() => void) | undefined
    let timer: number | undefined
    const install = (): void => {
      if (installed !== undefined) return
      const entry = ctx.slots.entries('sidebar.right.pane.tab').find(candidate => candidate.options?.key === BROWSER_SLOT_KEY)
      if (entry === undefined || typeof entry.component !== 'function') return
      const BrowserBody = entry.component as (props: any) => ReactNode
      const originalInject = entry.inject
      const Host = createBrowserDesignHost(BrowserBody)
      installed = ctx.slots.register({
        name: 'sidebar.right.pane.tab',
        key: BROWSER_SLOT_KEY,
        priority: -1000,
        locale: NS,
        store: entry.store,
        inject: (...args: unknown[]) => {
          let original: Record<string, unknown> = {}
          if (originalInject !== undefined) {
            try {
              original = (originalInject as (...a: unknown[]) => Record<string, unknown>)(...args)
            } catch (error) {
              console.warn('[design-mode] Browser slot injection failed', error)
            }
          }
          return {
            ...original,
            browserT: ctx.locale.bind(entry.locale ?? BROWSER_LOCALE),
          }
        },
      }, Host as (props: any) => ReactNode)
      if (timer !== undefined) {
        window.clearInterval(timer)
        timer = undefined
      }
    }
    install()
    if (installed === undefined) {
      timer = window.setInterval(install, 150)
    }
    return () => {
      if (timer !== undefined) window.clearInterval(timer)
      timer = undefined
      installed?.()
      installed = undefined
    }
  }), 'design-mode: browser body integration')

  const composerBar = ctx.slots.entries('conversation.composer.bar').find(entry => entry.children !== undefined)
  ctx.effect(() => ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name: 'conversation.input.overlay',
    id: 'design-mode.chat-bridge',
    order: -900,
    inject: (...args: unknown[]) => {
      if (composerBar?.inject === undefined) return {}
      try {
        return composerBar.inject(...args as never[]) as Record<string, unknown>
      } catch {
        return {}
      }
    },
  }, DesignChatBridge)), 'design-mode: chat bridge')
}
