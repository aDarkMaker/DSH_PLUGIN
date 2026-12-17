import type { ReactNode } from 'react'
import remote from '@adarkmaker/dsh-plugin-git-workflow/remote'
import { createGitWorkflowApi, type GitWorkflowRemote } from './api.ts'
import { GitWorkflowController } from './controller.ts'
import { GitDock } from './GitDock.tsx'
import { en, NS, zh } from './locales.ts'
import { ActiveWorkspaceTracker, type PanelInfoObserver, type SessionsService, type WorkspaceListObserver } from './workspace-tracker.ts'

interface LocaleService {
  register(namespace: string, dictionaries: { readonly zh: Record<string, string>; readonly en: Record<string, string> }): () => void
}

interface SlotsService {
  inject(name: string, install: () => unknown): unknown
  register(
    options: Record<string, unknown> & { readonly name: string },
    component: (props: any) => ReactNode,
  ): () => void
}

interface LayoutService {
  readonly panelInfo: PanelInfoObserver
  toggleSidebar(): void
}

interface RemoteService {
  $mount(contribution: unknown): Promise<unknown>
  readonly gitWorkflow: GitWorkflowRemote
}

interface ClientContext {
  readonly slots: SlotsService
  readonly locale: LocaleService
  readonly remote: RemoteService
  readonly workspaces: { readonly list: WorkspaceListObserver }
  readonly sessions: SessionsService
  readonly layout: LayoutService
  effect(work: () => (() => void) | void, label?: string): void
  inject(dependencies: string[], callback: (scope: ClientContext) => void): unknown
}

export const inject = ['slots', 'locale', 'remote']

export async function apply(ctx: ClientContext): Promise<void> {
  await ctx.remote.$mount(remote)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'git-workflow: dictionaries')
  ctx.inject(['remote.gitWorkflow', 'workspaces', 'sessions', 'layout'], (scope) => {
    const api = createGitWorkflowApi(scope.remote.gitWorkflow)
    const tracker = new ActiveWorkspaceTracker(scope.workspaces.list, scope.sessions, scope.layout.panelInfo)
    const controller = new GitWorkflowController(api, tracker)
    controller.start()
    scope.effect(() => () => controller.dispose(), 'git-workflow: controller')
    scope.slots.inject('sidebar.footer.action', () => scope.slots.register({
      name: 'sidebar.footer.action',
      id: 'git-workflow',
      order: 100,
      locale: NS,
      inject: () => ({ controller, toggleSidebar: () => scope.layout.toggleSidebar() }),
    }, GitDock as (props: any) => ReactNode))
  })
}
