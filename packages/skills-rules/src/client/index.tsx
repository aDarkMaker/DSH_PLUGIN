import type { ReactNode } from 'react'
import remote from '@adarkmaker/dsh-plugin-skills-rules/remote'
import { createSkillsRulesApi, type SkillsRulesRemote } from './api.ts'
import { en, NS, zh } from './locales.ts'
import { SkillsRulesPage, type WorkspaceListSource } from './SkillsRulesPage.tsx'

const PANEL_ID = 'skills-rules'

interface SlotsService {
  inject(name: string, install: () => unknown): unknown
  register(
    options: Record<string, unknown> & { readonly name: string },
    component: (props: any) => ReactNode,
  ): () => void
}

interface LocaleService {
  register(namespace: string, dictionaries: { readonly zh: Record<string, string>; readonly en: Record<string, string> }): () => void
  bind(namespace: string): (key: string) => string
}

interface WorkspaceService {
  readonly list: WorkspaceListSource
}

interface LayoutService {
  selectPanel(id: string): void
}

interface RemoteService {
  $mount(contribution: unknown): Promise<unknown>
  readonly skillsRules: SkillsRulesRemote
}

interface ClientContext {
  readonly slots: SlotsService
  readonly locale: LocaleService
  readonly remote: RemoteService
  readonly workspaces: WorkspaceService
  readonly layout: LayoutService
  effect(work: () => unknown, label?: string): void
  inject(dependencies: string[], callback: (scope: ClientContext) => void): unknown
}

export const inject = ['slots', 'locale', 'remote']

function SidebarIcon({ size = 20 }: { readonly size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M11 7.25h10.5a4 4 0 0 1 4 4v13.5a4 4 0 0 1-4 4H11a1.75 1.75 0 0 1-1.75-1.75V9A1.75 1.75 0 0 1 11 7.25Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M13.5 13h5.5M13.5 17.5h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="m22.4 22.1 1.9 1.9 3.7-4.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export async function apply(ctx: ClientContext): Promise<void> {
  await ctx.remote.$mount(remote)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'skills-rules: dictionaries')
  ctx.inject(['remote.skillsRules', 'workspaces', 'layout'], (scope) => {
    const api = createSkillsRulesApi(scope.remote.skillsRules)
    const translate = scope.locale.bind(NS)
    const workspaces = scope.workspaces.list
    const openPlugins = (): void => {
      scope.layout.selectPanel('plugins')
    }

    scope.slots.inject('sidebar.panellist', () => scope.slots.register({
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: 1,
      label: () => translate('nav'),
      locale: NS,
    }, SidebarIcon))

    scope.slots.inject('main', () => scope.slots.register({
      name: 'main',
      key: PANEL_ID,
      locale: NS,
      inject: () => ({ api, workspaces, openPlugins }),
    }, SkillsRulesPage as (props: any) => ReactNode))
  })
}
