import type { ReactNode } from 'react'
import { en, NS, zh } from './locales.ts'
import { MarkdownComposerOverlay, type TrackTrigger } from './view.tsx'
import { InlineCommandRegistry, type InputTriggerRegistryLike } from './inline-commands.ts'
import { UserMarkdownText } from './user-markdown.tsx'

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

interface SessionsService {
  scope(sessionId: string): unknown
}

interface RemoteCommands {
  list(sessionId: string): Promise<unknown>
}

interface ClientContext {
  slots: SlotsService
  locale: LocaleService
  effect(work: () => (() => void) | void, label?: string): void
  inject(dependencies: string[], callback: (scope: ClientContext & {
    inputTriggers?: InputTriggerRegistryLike
    sessions?: SessionsService
    remote?: { commands?: RemoteCommands }
  }) => void): unknown
}

export const inject = ['slots', 'locale']

export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'markdown-input: dictionaries')

  ctx.slots.inject('conversation.user.text.node', () => ctx.slots.register({
    name: 'conversation.user.text.node',
    key: 'text',
    priority: -1000,
    locale: NS,
  }, UserMarkdownText))

  let triggerService: InputTriggerRegistryLike | undefined
  let sessions: SessionsService | undefined
  let remoteCommands: RemoteCommands | undefined
  const inlineCommands = new InlineCommandRegistry(async (sessionId) => {
    if (remoteCommands === undefined) throw new Error('command catalog unavailable')
    return remoteCommands.list(sessionId)
  })

  ctx.inject(['inputTriggers', 'sessions', 'remote', 'remote.commands'], (scope) => {
    const commands = scope.remote?.commands
    const triggers = scope.inputTriggers
    const sessionService = scope.sessions
    if (commands === undefined || triggers === undefined || sessionService === undefined) return
    remoteCommands = commands
    triggerService = triggers
    sessions = sessionService
    scope.effect(() => inlineCommands.register(triggers), 'markdown-input: inline slash commands')
  })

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
      let borrowed: Record<string, unknown> = {}
      if (official?.inject !== undefined) {
        try {
          borrowed = official.inject(...args as never[]) as Record<string, unknown>
        } catch {
          borrowed = {}
        }
      }
      const sessionId = (borrowed as { sessionId?: unknown }).sessionId
      let trackTrigger: TrackTrigger | undefined
      if (typeof sessionId === 'string') {
        const session = sessionId
        trackTrigger = (draft, caret, tier, rev) => {
          if (sessions === undefined || triggerService === undefined) return
          const actx = sessions.scope(session)
          if (actx === undefined || actx === null) return
          try {
            triggerService.sessionOf(actx).track(draft, caret, { tier }, rev)
          } catch (error) {
            console.warn('[markdown-input] trigger tracking failed', error)
          }
        }
      }
      return { ...borrowed, inlineCommands, trackTrigger }
    },
  }, MarkdownComposerOverlay))
}
