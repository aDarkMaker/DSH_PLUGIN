import type { Context } from '@deepseek-ai/cordis'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { IdeFiles, type IdeOperations } from './ide-files.ts'
import { openNativeWindow, pickNativeDirectory } from './native-window.ts'
import type {
  IdeAsset, IdeDeleteRequest, IdeEntry, IdeEnvironment, IdeFileList, IdeImportExternalRequest, IdeImportExternalOutcome,
  IdePathOutcome, IdePathRequest, IdePortInfo, IdeReadResult,
  IdeRenameDirectoryRequest, IdeRenameRequest, IdeResult, IdeSearchRequest, IdeSearchResult, IdeTarget, IdeTypecheckResult, IdeWriteOutcome,
  IdeFolderPickOutcome, IdeWriteRequest, IdeWindowOutcome,
} from './types.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    codeIde: CodeIdeService
  }
}

export class CodeIdeService extends TypertRemoteService {
  static inject = ['sessions', 'workingDirectory', 'fs']

  private readonly files: IdeOperations
  private readonly context: Context

  constructor(ctx: Context) {
    super(ctx, 'codeIde')
    this.context = ctx
    this.files = new IdeFiles(ctx as never)
  }

  private windowUrl(sessionId: string, native = false): string | undefined {
    const context = this.context as Context & { readonly get: (name: string) => any; readonly emit: Function }
    const webServer = context.get('webServer')
    if (webServer === undefined) return undefined
    const webApp = context.get('webApp')
    const base: string = typeof webApp?.getAdvertisedUrl === 'function'
      ? webApp.getAdvertisedUrl()
      : webServer.getOrigin()
    const entries: { readonly url?: unknown }[] = []
    context.emit(webServer, 'webserver/entry-url', base, entries)
    const entry = entries.find(candidate => typeof candidate.url === 'string' && candidate.url.includes('token='))
      ?? entries.find(candidate => typeof candidate.url === 'string')
    if (typeof entry?.url !== 'string') return undefined
    const url = new URL(entry.url)
    const hash = new URLSearchParams({ 'ide-window': '1', session: sessionId })
    if (native) hash.set('native', '1')
    url.hash = hash.toString()
    return url.href
  }

  private launchWindow(url: string): boolean {
    const spawnDetached = (command: string, args: readonly string[]): boolean => {
      try {
        const child = spawn(command, [...args], { detached: true, stdio: 'ignore' })
        child.on('error', () => undefined)
        child.unref()
        return true
      } catch {
        return false
      }
    }

    if (process.platform === 'darwin') {
      const browsers = [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      ]
      const browser = browsers.find(path => existsSync(path))
      if (browser !== undefined) {
        const appName = browser.includes('Google Chrome') ? 'Google Chrome' : 'Microsoft Edge'
        return spawnDetached('/usr/bin/open', ['-na', appName, '--args', `--app=${url}`, '--disable-features=Translate,TranslateUI', '--disable-translate'])
      }
      return spawnDetached('/usr/bin/open', [url])
    }
    if (process.platform === 'win32') {
      const programFiles = process.env.PROGRAMFILES ?? 'C:\\Program Files'
      const browsers = [
        join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      ]
      const browser = browsers.find(path => existsSync(path))
      if (browser !== undefined) return spawnDetached(browser, [`--app=${url}`, '--disable-features=Translate,TranslateUI', '--disable-translate'])
      return spawnDetached('cmd', ['/c', 'start', '', url])
    }
    for (const browser of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']) {
      const found = spawnDetached(browser, [`--app=${url}`, '--disable-features=Translate,TranslateUI', '--disable-translate'])
      if (found) return true
    }
    return spawnDetached('xdg-open', [url])
  }

  @Remote('ideOpenWindow')
  async openWindow(sessionId: string): Promise<IdeResult<IdeWindowOutcome>> {
    if (process.platform === 'darwin') {
      const url = this.windowUrl(sessionId, true)
      if (url === undefined) {
        return { ok: false, error: { code: 'IO_ERROR', message: 'Desktop window URL is unavailable' } }
      }
      const opened = await openNativeWindow(url, sessionId)
      if (!opened.ok) {
        return { ok: false, error: { code: 'IO_ERROR', message: opened.error ?? 'Could not open DSH window' } }
      }
      return { ok: true, value: { opened: true } }
    }
    const url = this.windowUrl(sessionId)
    if (url === undefined) {
      return { ok: false, error: { code: 'IO_ERROR', message: 'Desktop browser window is unavailable' } }
    }
    if (!this.launchWindow(url)) {
      return { ok: false, error: { code: 'IO_ERROR', message: 'Could not launch browser window' } }
    }
    return { ok: true, value: { opened: true } }
  }

  @Remote('idePickFolder')
  async pickFolder(sessionId: string): Promise<IdeResult<IdeFolderPickOutcome>> {
    const target = await this.files.target(sessionId)
    if (!target.ok) return target
    const picked = await pickNativeDirectory(sessionId, 'Select Workspace Directory', target.value.root)
    if (!picked.ok) {
      return { ok: false, error: { code: 'IO_ERROR', message: picked.error ?? 'Could not open folder chooser' } }
    }
    return { ok: true, value: { path: picked.path ?? null } }
  }

  @Remote('ideTarget')
  target(sessionId: string): Promise<IdeResult<IdeTarget>> {
    return this.files.target(sessionId)
  }

  @Remote('ideImportExternal')
  importExternal(sessionId: string, request: IdeImportExternalRequest, signal: AbortSignal): Promise<IdeResult<IdeImportExternalOutcome>> {
    return this.files.importExternal(sessionId, request, signal)
  }

  @Remote('ideList')
  list(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<readonly IdeEntry[]>> {
    return this.files.list(sessionId, path, signal)
  }

  @Remote('ideRead')
  read(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeReadResult>> {
    return this.files.read(sessionId, path, signal)
  }

  @Remote('ideWrite')
  write(sessionId: string, request: IdeWriteRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>> {
    return this.files.write(sessionId, request, signal)
  }

  @Remote('ideRename')
  rename(sessionId: string, request: IdeRenameRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>> {
    return this.files.rename(sessionId, request, signal)
  }

  @Remote('ideRemove')
  remove(sessionId: string, request: IdeDeleteRequest, signal: AbortSignal): Promise<IdeResult<{ readonly path: string }>> {
    return this.files.remove(sessionId, request, signal)
  }

  @Remote('ideCreateDirectory')
  createDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>> {
    return this.files.createDirectory(sessionId, request, signal)
  }

  @Remote('ideRenameDirectory')
  renameDirectory(sessionId: string, request: IdeRenameDirectoryRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>> {
    return this.files.renameDirectory(sessionId, request, signal)
  }

  @Remote('ideRemoveDirectory')
  removeDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>> {
    return this.files.removeDirectory(sessionId, request, signal)
  }

  @Remote('ideReveal')
  reveal(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>> {
    return this.files.reveal(sessionId, request, signal)
  }

  @Remote('idePorts')
  ports(sessionId: string, signal: AbortSignal): Promise<IdeResult<readonly IdePortInfo[]>> {
    return this.files.ports(sessionId, signal)
  }

  @Remote('ideFiles')
  filesOf(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeFileList>> {
    return this.files.files(sessionId, signal)
  }

  @Remote('ideSearch')
  search(sessionId: string, request: IdeSearchRequest, signal: AbortSignal): Promise<IdeResult<IdeSearchResult>> {
    return this.files.search(sessionId, request, signal)
  }

  @Remote('ideAsset')
  asset(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeAsset>> {
    return this.files.asset(sessionId, path, signal)
  }

  @Remote('ideEnvironment')
  environment(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeEnvironment>> {
    return this.files.environment(sessionId, signal)
  }

  @Remote('ideTypecheck')
  typecheck(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeTypecheckResult>> {
    return this.files.typecheck(sessionId, signal)
  }

}

export type * from './types.ts'

export default CodeIdeService
