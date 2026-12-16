import type { ReactNode } from 'react'
import { en, NS, zh } from './locales.ts'
import { MarkdownComposerOverlay } from './view.tsx'

interface SlotEntry {
  readonly component: unknown
  readonly children?: Readonly<Record<string, unknown>>
  readonly inject?: (...args: never[]) => Record<string, unknown>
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
}

interface ClientContext {
  slots: SlotsService
  locale: LocaleService
  effect(work: () => (() => void) | void, label?: string): void
}

export const inject = ['slots', 'locale']

export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'markdown-input: dictionaries')

  ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name: 'conversation.input.overlay',
    id: 'markdown-input.editor',
    order: -1000,
    locale: NS,
    inject: (...args: unknown[]) => {
      // The overlay is declared by the official composer bar; borrow its
      // keyboard, intake, and observable seats so the custom editor has the
      // same submit, menu, attachment, and retry behavior.
      const official = ctx.slots.entries('conversation.composer.bar').find(entry => entry.children !== undefined)
      if (official?.inject === undefined) return {}
      try {
        return official.inject(...args as never[]) as Record<string, unknown>
      } catch {
        return {}
      }
    },
  }, MarkdownComposerOverlay))
}
