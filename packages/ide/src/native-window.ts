// Electron exposes BrowserWindow only to the main process; the Plugin Host reaches it through the running
// desktop process's Node inspector instead of cloning or modifying the signed DSH application bundle.
import { fileURLToPath } from 'node:url'

const INSPECTOR_ORIGIN = 'http://127.0.0.1:9229'
const DRAG_PRELOAD_PATH = fileURLToPath(new URL('../drag-preload.cjs', import.meta.url))
const DRAG_ICON_PATH = fileURLToPath(new URL('../drag-icon.png', import.meta.url))

interface InspectorTarget {
  readonly webSocketDebuggerUrl?: string
}

interface InspectorReply {
  readonly id?: number
  readonly result?: {
    readonly result?: { readonly type?: string; readonly value?: unknown }
    readonly exceptionDetails?: { readonly text?: string; readonly exception?: { readonly description?: string } }
  }
  readonly error?: { readonly message?: string }
}

export interface NativeWindowOutcome {
  readonly ok: boolean
  readonly error?: string
}

const sleep = (milliseconds: number): Promise<void> => new Promise(resolve => { setTimeout(resolve, milliseconds) })

async function readInspectorTarget(): Promise<InspectorTarget | undefined> {
  try {
    const response = await fetch(`${INSPECTOR_ORIGIN}/json/list`, { signal: AbortSignal.timeout(400) })
    if (!response.ok) return undefined
    const targets = await response.json() as InspectorTarget[]
    return targets.find(target => typeof target.webSocketDebuggerUrl === 'string')
  } catch {
    return undefined
  }
}

function windowExpression(url: string, sessionId: string, mainPid: number): string {
  const request = JSON.stringify({
    url,
    sessionId,
    title: 'IDE — DeepSeek Harness',
    preloadPath: DRAG_PRELOAD_PATH,
    dragIconPath: DRAG_ICON_PATH,
  })
  return `(() => {
    if (process.pid !== ${mainPid}) return { ok: false, error: 'The inspector belongs to another process' }
    const electron = process.mainModule?.require?.('electron')
    if (electron?.BrowserWindow === undefined) return { ok: false, error: 'DSH desktop BrowserWindow is unavailable' }
    const request = ${request}
    try {
      if (globalThis.__dshIdeDragIpc !== true && electron.ipcMain !== undefined) {
        globalThis.__dshIdeDragIpc = true
        electron.ipcMain.handle('gps-ide:drag-out', (event, paths) => {
          if (!Array.isArray(paths)) return
          const files = paths.filter(path => typeof path === 'string' && path.length > 0).slice(0, 100)
          if (files.length === 0 || event.sender.isDestroyed()) return
          const icon = electron.nativeImage.createFromPath(request.dragIconPath)
          if (icon.isEmpty() && process.platform === 'darwin') return
          event.sender.startDrag({ file: files[0], files, ...(icon.isEmpty() ? {} : { icon }) })
          return true
        })
      }
      if (globalThis.__dshIdeFullscreenIpc !== true && electron.ipcMain !== undefined) {
        globalThis.__dshIdeFullscreenIpc = true
        electron.ipcMain.handle('gps-ide:is-fullscreen', event => {
          const owner = electron.BrowserWindow.fromWebContents(event.sender)
          return owner?.isFullScreen?.() === true
        })
      }
      const windows = (globalThis.__dshIdeWindows ??= new Map())
      const previous = windows.get(request.sessionId)
      if (previous !== undefined && !previous.isDestroyed()) {
        if (previous.isMinimized()) previous.restore()
        previous.show()
        previous.focus()
        return { ok: true, reused: true }
      }
      const mac = process.platform === 'darwin'
      const known = new Set(windows.values())
      const focused = electron.BrowserWindow.getFocusedWindow()
      const anchor = focused !== null && !known.has(focused)
        ? focused
        : electron.BrowserWindow.getAllWindows().find(candidate => !known.has(candidate) && candidate.isVisible())
      const area = (anchor === undefined
        ? electron.screen.getPrimaryDisplay()
        : electron.screen.getDisplayMatching(anchor.getBounds())).workArea
      const width = Math.min(1280, area.width - 24)
      const height = Math.min(820, area.height - 24)
      const source = anchor?.getBounds()
      const x = source === undefined
        ? area.x + Math.round((area.width - width) / 2)
        : Math.min(Math.max(source.x + 28, area.x), area.x + area.width - width)
      const y = source === undefined
        ? area.y + Math.round((area.height - height) / 2)
        : Math.min(Math.max(source.y + 28, area.y), area.y + area.height - height)
      const window = new electron.BrowserWindow({
        x,
        y,
        width,
        height,
        minWidth: 760,
        minHeight: 520,
        show: false,
        title: request.title,
        backgroundColor: mac ? '#00000000' : '#1b1b1c',
        ...(mac ? {
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 16, y: 13 },
          vibrancy: 'sidebar',
          visualEffectState: 'active',
          acceptFirstMouse: true,
        } : {}),
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
          webSecurity: true,
          devTools: true,
          preload: request.preloadPath,
        },
      })
      windows.set(request.sessionId, window)
      window.on('enter-full-screen', () => {
        if (!window.isDestroyed()) window.webContents.send('gps-ide:fullscreen-changed', true)
      })
      window.on('leave-full-screen', () => {
        if (!window.isDestroyed()) window.webContents.send('gps-ide:fullscreen-changed', false)
      })
      const positionTrafficLights = () => {
        if (!mac || typeof window.setWindowButtonPosition !== 'function') return
        try { window.setWindowButtonPosition({ x: 16, y: 13 }) } catch {}
      }
      positionTrafficLights()
      window.on('closed', () => {
        if (windows.get(request.sessionId) === window) windows.delete(request.sessionId)
      })
      window.on('page-title-updated', event => {
        event.preventDefault()
        window.setTitle(request.title)
      })
      window.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:/u.test(url)) void electron.shell.openExternal(url)
        return { action: 'deny' }
      })
      const show = () => {
        if (window.isDestroyed()) return
        positionTrafficLights()
        window.show()
        window.focus()
      }
      window.once('ready-to-show', show)
      window.loadURL(request.url).then(show).catch(error => {
        console.error('[dsh-ide] window load failed: ' + error.message)
      })
      return { ok: true, reused: false }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })()`
}

function directoryPickerExpression(sessionId: string, title: string, mainPid: number, defaultPath?: string): string {
  const request = JSON.stringify({ sessionId, title, defaultPath })
  return `(async () => {
    if (process.pid !== ${mainPid}) return { ok: false, error: 'The inspector belongs to another process' }
    const electron = process.mainModule?.require?.('electron')
    if (electron?.dialog?.showOpenDialog === undefined) return { ok: false, error: 'DSH desktop dialog is unavailable' }
    const request = ${request}
    try {
      const windows = globalThis.__dshIdeWindows
      let owner = windows?.get(request.sessionId)
      if (owner?.isDestroyed?.() === true) owner = undefined
      if (owner === undefined) {
        owner = electron.BrowserWindow.getAllWindows().find(candidate => {
          const url = candidate.webContents.getURL()
          return url.includes('ide-window=1') && url.includes('session=' + encodeURIComponent(request.sessionId))
        })
      }
      const options = {
        title: request.title,
        properties: ['openDirectory', 'createDirectory'],
        ...(typeof request.defaultPath === 'string' && request.defaultPath !== '' ? { defaultPath: request.defaultPath } : {}),
      }
      const result = owner === undefined
        ? await electron.dialog.showOpenDialog(options)
        : await electron.dialog.showOpenDialog(owner, options)
      return { ok: true, path: result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0] }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })()`
}

export interface NativeDirectoryOutcome {
  readonly ok: boolean
  readonly path?: string | null
  readonly error?: string
}

export async function pickNativeDirectory(sessionId: string, title = 'Select Workspace Directory', defaultPath?: string): Promise<NativeDirectoryOutcome> {
  if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') return { ok: false, error: 'Native dialog bridge is unavailable' }
  const mainPid = process.ppid
  if (!Number.isSafeInteger(mainPid) || mainPid <= 1) return { ok: false, error: 'DSH desktop process is unavailable' }
  let target = await readInspectorTarget()
  if (target === undefined) {
    try {
      process.kill(mainPid, 'SIGUSR1')
    } catch {
      return { ok: false, error: 'Could not enable the DSH desktop dialog bridge' }
    }
    for (let attempt = 0; attempt < 30 && target === undefined; attempt += 1) {
      await sleep(50)
      target = await readInspectorTarget()
    }
  }
  if (target?.webSocketDebuggerUrl === undefined) return { ok: false, error: 'DSH desktop dialog bridge did not start' }

  const socket = new WebSocket(target.webSocketDebuggerUrl)
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { reject(new Error('DSH desktop dialog bridge timed out')) }, 2000)
      socket.addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('DSH desktop dialog bridge could not connect')) }, { once: true })
    })
    let sequence = 0
    const evaluate = async (expression: string, timeoutMs = 5000): Promise<unknown> => {
      const id = ++sequence
      const reply = await new Promise<InspectorReply>((resolve, reject) => {
        const timer = setTimeout(() => { reject(new Error('DSH desktop dialog bridge did not answer')) }, timeoutMs)
        const handleMessage = (event: MessageEvent): void => {
          let message: InspectorReply
          try {
            message = JSON.parse(String(event.data)) as InspectorReply
          } catch {
            return
          }
          if (message.id !== id) return
          clearTimeout(timer)
          socket.removeEventListener('message', handleMessage)
          resolve(message)
        }
        socket.addEventListener('message', handleMessage)
        socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
      })
      if (reply.error !== undefined) throw new Error(reply.error.message ?? 'DSH desktop dialog bridge failed')
      if (reply.result?.exceptionDetails !== undefined) {
        throw new Error(reply.result.exceptionDetails.exception?.description ?? reply.result.exceptionDetails.text ?? 'DSH desktop dialog bridge threw')
      }
      return reply.result?.result?.value
    }
    const value = await evaluate(directoryPickerExpression(sessionId, title, mainPid, defaultPath), 10 * 60 * 1000) as
      { readonly ok?: boolean; readonly path?: unknown; readonly error?: string } | undefined
    try {
      await evaluate('setTimeout(() => process.getBuiltinModule("node:inspector").close(), 50); true')
    } catch {
      // The dialog result is authoritative; a closing transport can race its idle callback.
    }
    await sleep(120)
    if (value?.ok !== true) return { ok: false, error: value?.error ?? 'DSH desktop did not show a folder chooser' }
    return { ok: true, path: typeof value.path === 'string' ? value.path : null }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  } finally {
    socket.close()
  }
}

export async function openNativeWindow(url: string, sessionId: string): Promise<NativeWindowOutcome> {
  if (typeof WebSocket === 'undefined' || typeof fetch === 'undefined') return { ok: false, error: 'Native window bridge is unavailable' }
  const mainPid = process.ppid
  if (!Number.isSafeInteger(mainPid) || mainPid <= 1) return { ok: false, error: 'DSH desktop process is unavailable' }
  let target = await readInspectorTarget()
  if (target === undefined) {
    try {
      process.kill(mainPid, 'SIGUSR1')
    } catch {
      return { ok: false, error: 'Could not enable the DSH desktop window bridge' }
    }
    for (let attempt = 0; attempt < 30 && target === undefined; attempt += 1) {
      await sleep(50)
      target = await readInspectorTarget()
    }
  }
  if (target?.webSocketDebuggerUrl === undefined) return { ok: false, error: 'DSH desktop window bridge did not start' }

  const socket = new WebSocket(target.webSocketDebuggerUrl)
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { reject(new Error('DSH desktop window bridge timed out')) }, 2000)
      socket.addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
      socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('DSH desktop window bridge could not connect')) }, { once: true })
    })
    let sequence = 0
    const evaluate = async (expression: string): Promise<unknown> => {
      const id = ++sequence
      const reply = await new Promise<InspectorReply>((resolve, reject) => {
        const timer = setTimeout(() => { reject(new Error('DSH desktop window bridge did not answer')) }, 5000)
        const handleMessage = (event: MessageEvent): void => {
          let message: InspectorReply
          try {
            message = JSON.parse(String(event.data)) as InspectorReply
          } catch {
            return
          }
          if (message.id !== id) return
          clearTimeout(timer)
          socket.removeEventListener('message', handleMessage)
          resolve(message)
        }
        socket.addEventListener('message', handleMessage)
        socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
      })
      if (reply.error !== undefined) throw new Error(reply.error.message ?? 'DSH desktop window bridge failed')
      if (reply.result?.exceptionDetails !== undefined) {
        throw new Error(reply.result.exceptionDetails.exception?.description ?? reply.result.exceptionDetails.text ?? 'DSH desktop window bridge threw')
      }
      return reply.result?.result?.value
    }
    const value = await evaluate(windowExpression(url, sessionId, mainPid)) as { readonly ok?: boolean; readonly error?: string } | undefined
    try {
      await evaluate('setTimeout(() => process.getBuiltinModule("node:inspector").close(), 50); true')
    } catch {
      // The evaluation that opens the window is authoritative; a closing transport can race its idle callback.
    }
    await sleep(120)
    if (value?.ok !== true) return { ok: false, error: value?.error ?? 'DSH desktop did not open an IDE window' }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  } finally {
    socket.close()
  }
}
