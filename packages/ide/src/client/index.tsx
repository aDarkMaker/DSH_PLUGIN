import { useLayoutEffect, useRef, type ReactNode } from 'react'
import remote from '@adarkmaker/dsh-plugin-ide/remote'
import { createCodeIdeApi, type IdeTransportRemote } from './api.ts'
import { IdePage } from './IdePage.tsx'
import { en, NS, zh } from './locales.ts'
import { ActiveIdeSessionTracker, type SessionsService, type WorkspaceListObserver } from './session-tracker.ts'
import type { SidebarRightService, WebTerminalsService } from './terminal-api.ts'
import type { WorkspaceFilesRemoteService } from './file-watch.ts'
import type { ProfileRemote, ProfileSkinService } from './profile-view.tsx'
import type { DirectoryFlowOwnerProps, OpenFolderServices } from './open-folder.ts'

const PANEL_ID = 'ide'

interface LocaleService {
  register(namespace: string, dictionaries: { readonly zh: Record<string, string>; readonly en: Record<string, string> }): () => void
  bind(namespace: string): (key: string) => string
}

interface SlotsService {
  inject(name: string, install: () => unknown): unknown
  register(
    options: Record<string, unknown> & { readonly name: string },
    component: (props: any) => ReactNode,
  ): () => void
}

interface LayoutService {
  readonly panelInfo: { getSnapshot(): { readonly activePanelId: string | null }; subscribe(listener: () => void): () => void }
  selectPanel(id: string | null): void
}

interface RemoteService extends WorkspaceFilesRemoteService {
  $mount(contribution: unknown): Promise<unknown>
  readonly codeIde: IdeTransportRemote
  readonly profileSkin?: ProfileSkinService
}

interface WorkspacesService {
  readonly list: WorkspaceListObserver
  create(input: { readonly path: string }): Promise<{ readonly workspaceId: string }>
}

interface UiWorkspaceService {
  connectWorkspace(workspaceId: string): Promise<string>
}

interface ClientContext {
  readonly slots: SlotsService
  readonly locale: LocaleService
  readonly remote: RemoteService
  readonly webTerminals: WebTerminalsService
  readonly sidebarRight: SidebarRightService
  readonly workspaces: WorkspacesService
  readonly uiWorkspace: UiWorkspaceService
  readonly sessions: SessionsService
  readonly layout: LayoutService
  effect(work: () => (() => void) | void, label?: string): void
  inject(dependencies: string[], callback: (scope: ClientContext) => void): unknown
}

export const inject = ['slots', 'locale', 'remote']

function SidebarIcon({ size = 16 }: { readonly size?: number }): ReactNode {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M14.5 12.5 8.5 18l6 5.5M21.5 12.5l6 5.5-6 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m19.5 10.5-3 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

function IdeLauncher({ launch }: { readonly launch: () => void }): null {
  useLayoutEffect(() => { launch() }, [launch])
  return null
}


function windowRequestFromHash(): { readonly sessionId: string; readonly native: boolean } | null {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.hash.slice(1))
  if (params.get('ide-window') !== '1') return null
  const sessionId = params.get('session')
  if (sessionId === null) return null
  return { sessionId, native: params.get('native') === '1' }
}

function IdeWindowHost(props: any): ReactNode {
  const layer = useRef<HTMLDivElement | null>(null)
  const Portal = props.useDocumentPortal()
  useLayoutEffect(() => {
    const node = layer.current
    if (node === null) return
    const previousTitle = document.title
    document.title = 'IDE'
    const changed: HTMLElement[] = []
    for (const child of Array.from(document.body.children)) {
      if (!(child instanceof HTMLElement) || child.contains(node)) continue
      if (!child.inert) {
        child.inert = true
        changed.push(child)
      }
    }
    return () => {
      for (const child of changed) child.inert = false
      document.title = previousTitle
    }
  }, [])
  const renderDirectoryPicker = (owner: DirectoryFlowOwnerProps): ReactNode => {
    if (typeof props.renderFactorySlot !== 'function') return null
    const browser = props.renderFactorySlot('directory.browser', owner, { fallback: null })
    if (browser !== null && browser !== undefined) return browser
    return props.renderFactorySlot('directory.browser.web', owner, { fallback: null })
  }
  return (
    <Portal>
      <div ref={layer} className={`gps-ide-windowShell${props.native ? ' is-nativeWindow' : ''}`} data-shortcut-modal="ide" role="dialog" aria-modal="true">
        <IdePage
          api={props.api}
          t={props.t}
          terminals={props.terminals}
          sidebarRight={props.sidebarRight}
          sessionId={props.sessionId}
          visible
          watchRemote={props.watchRemote}
          workspaces={props.workspaces}
          profileRemote={props.profileRemote}
          folderServices={props.folderServices}
          renderDirectoryPicker={renderDirectoryPicker}
        />
      </div>
    </Portal>
  )
}

export async function apply(ctx: ClientContext): Promise<void> {
  await ctx.remote.$mount(remote)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ide: dictionaries')
  const windowRequest = windowRequestFromHash()
  ctx.inject([
    'remote.codeIde', 'remote.workspaceFiles', 'workspaces', 'uiWorkspace', 'sessions', 'layout', 'webTerminals', 'sidebarRight',
  ], (scope) => {
    const translate = scope.locale.bind(NS)
    const api = createCodeIdeApi(scope.remote.codeIde)
    const folderServices: OpenFolderServices = {
      createWorkspace: path => scope.workspaces.create({ path }),
      connectWorkspace: workspaceId => scope.uiWorkspace.connectWorkspace(workspaceId),
      openWindow: sessionId => api.openWindow(sessionId),
    }
    const profileRemote: { profileSkin?: ProfileSkinService } = {}
    scope.inject(['remote.profileSkin'], (profileScope) => {
      const service = profileScope.remote.profileSkin
      if (service !== undefined) profileRemote.profileSkin = service
    })

    if (windowRequest !== null) {
      scope.slots.inject('shell.overlay', () => scope.slots.register({
        name: 'shell.overlay',
        id: 'ide-window',
        inject: () => ({
          api,
          t: translate,
          watchRemote: scope.remote,
          profileRemote: profileRemote as ProfileRemote,
          terminals: scope.webTerminals,
          sidebarRight: scope.sidebarRight,
          workspaces: scope.workspaces.list,
          folderServices,
          sessionId: windowRequest.sessionId,
          native: windowRequest.native,
        }),
      }, IdeWindowHost))
      return
    }

    const tracker = new ActiveIdeSessionTracker(scope.workspaces.list, scope.sessions, scope.layout.panelInfo)
    tracker.start()
    scope.effect(() => () => tracker.dispose(), 'ide: launch tracker')
    let lastSessionId: string | undefined = scope.sidebarRight.mounted.getSnapshot()
    scope.effect(() => scope.sidebarRight.mounted.subscribe(() => {
      const next = scope.sidebarRight.mounted.getSnapshot()
      if (next !== undefined) lastSessionId = next
    }), 'ide: page launch session')

    scope.effect(() => {
      const closeLegacyPage = (): void => {
        const mounted = scope.sidebarRight.mounted.getSnapshot()
        if (mounted === undefined) return
        for (const tab of scope.sidebarRight.openTabs.getSnapshot()) {
          if (tab.kind === 'ide' && tab.sessionId === mounted) {
            try {
              scope.sidebarRight.close(tab.tabId)
            } catch {
              // A disappearing tab is already closed.
            }
          }
        }
      }
      closeLegacyPage()
      return scope.sidebarRight.mounted.subscribe(closeLegacyPage)
    }, 'ide: close legacy pages')

    const launch = (): void => {
      const sessionId = tracker.getSnapshot()?.sessionId ?? lastSessionId
      scope.layout.selectPanel(null)
      if (sessionId === undefined) return
      void api.openWindow(sessionId).then(result => {
        if (!result.ok) console.warn('IDE window could not open:', result.error.message)
      }, error => {
        console.warn('IDE window could not open:', error instanceof Error ? error.message : String(error))
      })
    }

    scope.slots.inject('sidebar.panellist', () => scope.slots.register({
      name: 'sidebar.panellist',
      id: PANEL_ID,
      order: -10,
      label: () => translate('nav'),
      locale: NS,
    }, SidebarIcon))

    scope.slots.inject('main', () => scope.slots.register({
      name: 'main',
      key: PANEL_ID,
      inject: () => ({ launch }),
    }, IdeLauncher))
  })
}
