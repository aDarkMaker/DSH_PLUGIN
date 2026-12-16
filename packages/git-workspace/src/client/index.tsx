import type { ReactNode } from 'react'
import remote from '@adarkmaker/dsh-plugin-git-workspace/remote'
import type { CloneFromUrlFrame, CloneFromUrlRequest, CloneFromUrlResult } from '../types.ts'
import { GitWorkspaceDirectoryFlow } from './DirectoryFlow.tsx'
import type { GitWorkspaceApi, DirectoryFlowProps } from './DirectoryFlow.tsx'
import { en, NS, zh } from './locales.ts'

const SLOTS = [
  'conversation.hero.workspace.directoryFlow',
  'sidebar.workspaces.directoryFlow',
  'workspace.picker.directoryFlow',
] as const

interface SlotsService {
  inject(name: string, install: () => unknown): unknown
  register(
    options: { name: string; id?: string; order?: number; priority?: number; locale?: string; inject?: () => GitWorkspaceApi },
    component: (props: DirectoryFlowProps) => ReactNode,
  ): unknown
}

interface LocaleService {
  register(namespace: string, dictionaries: { zh: Record<string, string>; en: Record<string, string> }): () => void
}

interface RemoteService {
  $mount(contribution: unknown): Promise<unknown>
  $host?: { readonly home?: string }
  gitWorkspace: {
    cloneFromUrl(request: CloneFromUrlRequest, signal?: AbortSignal): Promise<
      | { ok: true; value: CloneFromUrlResult }
      | { ok: false; error: { message?: string } }
    >
    cloneFromUrlStream(request: CloneFromUrlRequest, signal?: AbortSignal): AsyncIterable<CloneFromUrlFrame>
  }
}

interface ClientContext {
  slots: SlotsService
  locale: LocaleService
  remote: RemoteService
  effect(work: () => (() => void) | void, label?: string): void
  inject(dependencies: string[], callback: (scope: { slots: SlotsService; remote: RemoteService }) => void): unknown
}

export const inject = ['slots', 'locale', 'remote']

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return typeof error === 'object' && error !== null && 'message' in error && typeof (error as { message?: unknown }).message === 'string'
    ? (error as { message: string }).message
    : String(error)
}

export async function apply(ctx: ClientContext): Promise<void> {
  await ctx.remote.$mount(remote)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'git-workspace: dictionaries')
  ctx.inject(['remote.gitWorkspace'], (scope) => {
    const api: GitWorkspaceApi = {
      cloneFromUrl: async (request, signal, onProgress) => {
        try {
          for await (const frame of scope.remote.gitWorkspace.cloneFromUrlStream(request, signal)) {
            if (frame.type === 'progress') {
              onProgress?.(frame.progress)
              continue
            }
            return frame.result
          }
          return { ok: false, error: { code: 'clone-failed', message: 'The clone stream ended without a result.' } }
        } catch (reason: unknown) {
          return {
            ok: false,
            error: { code: signal.aborted ? 'cancelled' : 'clone-failed', message: messageOf(reason) },
          }
        }
      },
      getHomeDirectory: () => {
        const home = scope.remote.$host?.home
        return typeof home === 'string' && home !== '' ? home : undefined
      },
    }
    for (const slot of SLOTS) {
      scope.slots.inject(slot, () => scope.slots.register({
        name: slot,
        priority: -1,
        locale: NS,
        inject: () => api,
      }, GitWorkspaceDirectoryFlow))
    }
  })
}
