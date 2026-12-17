import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { designChatMailbox, nextId } from './chat.ts'
import {
  clampRect, markBounds, noteAnchor, noteBounds, padRect, rectFromPoints, unionRects, arrowHead,
} from './geometry.ts'
import { designProbeSource, PROBE_GLOBAL } from './guest.ts'
import type { Translate } from './locales.ts'
import { DEVICE_PRESETS, type DeviceViewport } from './devices.ts'
import { buildDesignPrompt, elementLabel } from './prompt.ts'
import {
  CSS_EDITABLE_PROPERTIES, type ChatAction, type ChatImage, type DesignNote, type ElementInfo, type Mark, type PageInfo, type Point, type Rect,
} from './protocol.ts'
import cssText from './styles.css'
import html2canvasSource from './vendor/html2canvas.min.js.txt'

export interface WebviewElement extends HTMLElement {
  loadURL(url: string): Promise<void>
  getURL(): string
  getTitle(): string
  canGoBack(): boolean
  canGoForward(): boolean
  clearHistory(): void
  goBack(): void
  goForward(): void
  reload(): void
  executeJavaScript(code: string, userGesture?: boolean): Promise<unknown>
  capturePage(rect?: { x: number; y: number; width: number; height: number }): Promise<{ toDataURL(): string; getSize(): { width: number; height: number } }>
}

interface Snapshot {
  readonly dataUrl: string
  readonly image: HTMLImageElement
  readonly width: number
  readonly height: number
  readonly page: PageInfo
}

interface StoredNote extends DesignNote {
  readonly image?: ChatImage
}

type Tool = 'select' | 'draw' | 'rectangle' | 'ellipse' | 'arrow'
type DragKind = 'click' | 'draw' | 'rectangle' | 'ellipse' | 'arrow'

interface DragState {
  readonly kind: DragKind
  readonly start: Point
  readonly current: Point
  readonly points: readonly Point[]
  readonly moved: boolean
  readonly pointerId: number
  readonly lockAxis: boolean
  readonly fromCenter: boolean
}

interface InlineEdit {
  readonly ref: string
  readonly rect: Rect
  readonly original: string
  readonly value: string
  readonly targetLabel: string
  readonly fontSize?: string
}

interface Notice {
  readonly level: 'info' | 'error'
  readonly text: string
}

interface OverlayState {
  readonly active: boolean
  readonly hover: ElementInfo | null
  readonly selected: readonly ElementInfo[]
  readonly area: Rect | null
  readonly marks: readonly Mark[]
  readonly pins: readonly { readonly point: Point; readonly index: number }[]
  readonly drag: DragState | null
  readonly inlineEdit: InlineEdit | null
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean
  readonly 0?: { readonly transcript?: string }
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number
  readonly results: { readonly length: number; readonly [index: number]: SpeechRecognitionResultLike | undefined }
}

interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { readonly error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

const COLOR_INK = '#e5484d'

const TOOL_LABEL_KEYS = {
  select: 'tool.select',
  draw: 'tool.draw',
  rectangle: 'tool.rect',
  ellipse: 'tool.ellipse',
  arrow: 'tool.arrow',
} as const

type GlyphName = 'back' | 'forward' | 'reload' | 'select' | 'draw' | 'rectangle' | 'ellipse' | 'arrow' | 'close' | 'mic' | 'check' | 'device' | 'rotate' | 'annotate'

function ModeGlyph({ name }: { name: GlyphName }): ReactNode {
  const base = { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', className: 'dm-icon', 'aria-hidden': true } as const
  const line = { stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  switch (name) {
    case 'back':
      return <svg {...base}><path {...line} d="M10 3.25 5.25 8 10 12.75" /></svg>
    case 'forward':
      return <svg {...base}><path {...line} d="M6 3.25 10.75 8 6 12.75" /></svg>
    case 'reload':
      return <svg {...base}><path {...line} d="M12.8 8a4.8 4.8 0 1 1-1.35-3.3" /><path {...line} d="M12.8 2.2v3.1h-3.1" /></svg>
    case 'select':
      return <svg {...base}><path {...line} d="M3.2 2.3 13 7.1l-4.2 1.2-1.2 4.1L3.2 2.3Z" /></svg>
    case 'draw':
      return <svg {...base}><path {...line} d="m2.8 13.2.7-2.8L11 2.9l2.1 2.1-7.5 7.5-2.8.7Z" /><path {...line} d="m10.3 3.6 2.1 2.1" /></svg>
    case 'rectangle':
      return <svg {...base}><rect {...line} x="2.6" y="3.3" width="10.8" height="9.4" rx="1.2" /></svg>
    case 'ellipse':
      return <svg {...base}><ellipse {...line} cx="8" cy="8" rx="5.4" ry="4.2" /></svg>
    case 'arrow':
      return <svg {...base}><path {...line} d="M3.2 12.8 12.8 3.2M6.4 3.2h6.4v6.4" /></svg>
    case 'close':
      return <svg {...base}><path {...line} d="m4 4 8 8M12 4l-8 8" /></svg>
    case 'check':
      return <svg {...base}><path {...line} d="m3.2 8.4 3.1 3.1 6.5-7.2" /></svg>
    case 'annotate':
      return <svg {...base}><rect {...line} x="2.2" y="2.4" width="11.6" height="9.6" rx="2" /><path {...line} d="M2.5 5.4h11" /><path d="m7.5 6.7 4.2 2-1.8.5-.6 1.9-1.8-4.4Z" fill="currentColor" /></svg>
    case 'device':
      return <svg {...base}><rect {...line} x="4.2" y="1.8" width="7.6" height="12.4" rx="1.7" /><path {...line} d="M7.1 12h1.8" /></svg>
    case 'rotate':
      return <svg {...base}><path {...line} d="M12.4 5.4A4.8 4.8 0 1 0 12.6 9.8" /><path {...line} d="M12.6 1.9v3.5H9.1" /></svg>
    case 'mic':
      return <svg {...base}><rect {...line} x="5.8" y="2.2" width="4.4" height="7" rx="2.2" /><path {...line} d="M3.6 7.3a4.4 4.4 0 0 0 8.8 0M8 11.7v2.1" /></svg>
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}


function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('snapshot image could not be decoded'))
    image.src = dataUrl
  })
}

function withTimeout<T>(promise: Promise<T>, milliseconds: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => { reject(new Error(label + ' timed out')) }, milliseconds)
    promise.then(value => { clearTimeout(timer); resolve(value) }, error => { clearTimeout(timer); reject(error) })
  })
}

function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target.isContentEditable) return true
  return false
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === 'ERR_ABORTED'
}

function noteHasContent(note: DesignNote): boolean {
  return note.text.trim() !== '' || note.cssEdits.length > 0 || note.textEdits.length > 0 || note.marks.length > 0
}

function targetSummary(note: DesignNote): string {
  if (note.targets.length > 0) {
    return note.targets.map(target => `<${elementLabel(target)}>`).join('  ')
  }
  if (note.area !== undefined) return `area ${Math.round(note.area.width)} × ${Math.round(note.area.height)}`
  if (note.marks.length > 0) return 'markup'
  return ''
}

function shapeEndpoints(drag: { start: Point; current: Point; lockAxis: boolean; fromCenter: boolean; kind: DragKind }): { from: Point; to: Point } {
  let end = drag.current
  if (drag.lockAxis) {
    const width = Math.abs(end.x - drag.start.x)
    const height = Math.abs(end.y - drag.start.y)
    end = width >= height ? { x: end.x, y: drag.start.y } : { x: drag.start.x, y: end.y }
  }
  if (drag.fromCenter && (drag.kind === 'rectangle' || drag.kind === 'ellipse')) {
    const rx = Math.abs(end.x - drag.start.x)
    const ry = Math.abs(end.y - drag.start.y)
    return { from: { x: drag.start.x - rx, y: drag.start.y - ry }, to: { x: drag.start.x + rx, y: drag.start.y + ry } }
  }
  return { from: drag.start, to: end }
}

function drawMarkPath(context: CanvasRenderingContext2D, mark: Mark): void {
  context.beginPath()
  if (mark.kind === 'draw') {
    const first = mark.points[0]
    if (first === undefined) return
    context.moveTo(first.x, first.y)
    for (let index = 1; index < mark.points.length; index += 1) {
      const point = mark.points[index]!
      context.lineTo(point.x, point.y)
    }
    context.stroke()
    return
  }
  if (mark.shape === 'arrow') {
    context.moveTo(mark.from.x, mark.from.y)
    context.lineTo(mark.to.x, mark.to.y)
    context.stroke()
    const head = arrowHead(mark.from, mark.to)
    context.beginPath()
    context.moveTo(head[0]!.x, head[0]!.y)
    context.lineTo(head[1]!.x, head[1]!.y)
    context.lineTo(head[2]!.x, head[2]!.y)
    context.stroke()
    return
  }
  const rect = rectFromPoints(mark.from, mark.to)
  if (mark.shape === 'rectangle') {
    context.rect(rect.x, rect.y, rect.width, rect.height)
    context.stroke()
    return
  }
  context.ellipse(rect.x + rect.width / 2, rect.y + rect.height / 2, Math.max(0.5, rect.width / 2), Math.max(0.5, rect.height / 2), 0, 0, Math.PI * 2)
  context.stroke()
}

function renderMarkElement(mark: Mark, key: string): ReactNode {
  if (mark.kind === 'draw') {
    const first = mark.points[0]
    if (first === undefined) return null
    const path = [`M ${first.x} ${first.y}`, ...mark.points.slice(1).map(point => `L ${point.x} ${point.y}`)].join(' ')
    return <path key={key} className="dm-mark" d={path} />
  }
  if (mark.shape === 'arrow') {
    const head = arrowHead(mark.from, mark.to)
    return (
      <g key={key} className="dm-mark">
        <line x1={mark.from.x} y1={mark.from.y} x2={mark.to.x} y2={mark.to.y} />
        <path d={`M ${head[0]!.x} ${head[0]!.y} L ${head[1]!.x} ${head[1]!.y} L ${head[2]!.x} ${head[2]!.y}`} />
      </g>
    )
  }
  const rect = rectFromPoints(mark.from, mark.to)
  if (mark.shape === 'rectangle') {
    return <rect key={key} className="dm-mark" x={rect.x} y={rect.y} width={rect.width} height={rect.height} />
  }
  return (
    <ellipse key={key} className="dm-mark" cx={rect.x + rect.width / 2} cy={rect.y + rect.height / 2}
      rx={Math.max(0.5, rect.width / 2)} ry={Math.max(0.5, rect.height / 2)} />
  )
}

export interface DesignSurfaceProps {
  readonly sessionId: string
  readonly t: Translate
  readonly webview: WebviewElement | null
  readonly url: string
  readonly title: string
  readonly viewport: { readonly left: number; readonly top: number; readonly width: number; readonly height: number } | null
  readonly device: DeviceViewport | null
  readonly onDeviceChange: (next: DeviceViewport | null) => void
  readonly toolbar: HTMLElement | null
}

export function DesignSurface({ sessionId, t, webview, url, title, viewport, device, onDeviceChange, toolbar }: DesignSurfaceProps): ReactNode {
  const [frameReady, setFrameReady] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [design, setDesign] = useState(false)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [tool, setTool] = useState<Tool>('select')
  const [hover, setHover] = useState<ElementInfo | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [note, setNote] = useState<StoredNote | null>(null)
  const [pending, setPending] = useState<StoredNote[]>([])
  const [pendingPage, setPendingPage] = useState<PageInfo | null>(null)
  const [batch, setBatch] = useState(false)
  const [showCss, setShowCss] = useState(false)
  const [showPending, setShowPending] = useState(false)
  const [inlineEdit, setInlineEdit] = useState<InlineEdit | null>(null)
  const [dictating, setDictating] = useState(false)

  const stageRef = useRef<HTMLDivElement | null>(null)
  const overlayRef = useRef<HTMLDivElement | null>(null)
  const webviewRef = useRef<WebviewElement | null>(null)
  const readyRef = useRef(false)
  const probeReadyRef = useRef(false)
  const designRef = useRef(false)
  const snapshotRef = useRef<Snapshot | null>(null)
  const toolRef = useRef<Tool>('select')
  const hoverRef = useRef<ElementInfo | null>(null)
  const noteRef = useRef<StoredNote | null>(null)
  const pendingRef = useRef<StoredNote[]>([])
  const pendingPageRef = useRef<PageInfo | null>(null)
  const batchRef = useRef(false)
  const inlineEditRef = useRef<InlineEdit | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const lastPointerRef = useRef<Point>({ x: 0, y: 0 })
  const inlineInputRef = useRef<HTMLInputElement | null>(null)
  const recaptureTimerRef = useRef<number | null>(null)
  const hoverAtRef = useRef(0)
  const dictationRef = useRef<SpeechRecognitionLike | null>(null)
  const dictationBaseRef = useRef('')
  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {})
  const recaptureRef = useRef<() => void>(() => {})

  webviewRef.current = webview
  designRef.current = design
  snapshotRef.current = snapshot
  toolRef.current = tool
  hoverRef.current = hover
  noteRef.current = note
  pendingRef.current = pending
  pendingPageRef.current = pendingPage
  batchRef.current = batch
  inlineEditRef.current = inlineEdit

  useEffect(() => {
    if (notice === null) return
    const timer = setTimeout(() => { setNotice(null) }, 4000)
    return () => { clearTimeout(timer) }
  }, [notice])

  async function guestCall<T>(method: string, ...args: unknown[]): Promise<T | null> {
    const element = webviewRef.current
    if (element === null || !readyRef.current) return null
    try {
      if (!probeReadyRef.current) {
        await element.executeJavaScript(designProbeSource(), true)
        probeReadyRef.current = true
      }
      const encoded = args.map(argument => JSON.stringify(argument)).join(', ')
      const code = `(() => { const probe = window[${JSON.stringify(PROBE_GLOBAL)}]; if (!probe) return null; return probe[${JSON.stringify(method)}](${encoded}); })()`
      return await element.executeJavaScript(code, true) as T | null
    } catch (error) {
      probeReadyRef.current = false
      console.warn('[design-mode] guest call failed', method, error)
      return null
    }
  }

  useEffect(() => {
    if (webview === null) {
      readyRef.current = false
      probeReadyRef.current = false
      setFrameReady(false)
      return
    }
    let disposed = false
    readyRef.current = false
    probeReadyRef.current = false
    try {
      const current = webview.getURL()
      if (current.startsWith('http://') || current.startsWith('https://')) {
        readyRef.current = true
        setFrameReady(true)
      }
    } catch {
      // A detached webview cannot report its URL yet.
    }
    const onReady = (): void => {
      if (disposed) return
      readyRef.current = true
      probeReadyRef.current = false
      setFrameReady(true)
    }
    const onStartLoading = (): void => {
      if (disposed) return
      probeReadyRef.current = false
    }
    const onNavigate = (): void => {
      if (disposed) return
      probeReadyRef.current = false
      if (pendingRef.current.length > 0) {
        pendingRef.current = []
        pendingPageRef.current = null
        setPending([])
        setPendingPage(null)
        setShowPending(false)
      }
      if (designRef.current) {
        if (recaptureTimerRef.current !== null) {
          clearTimeout(recaptureTimerRef.current)
          recaptureTimerRef.current = null
        }
        designRef.current = false
        setDesign(false)
        setNote(null)
        noteRef.current = null
        setHover(null)
        setShowCss(false)
        setSnapshot(null)
        snapshotRef.current = null
        setNotice({ level: 'info', text: t('env.navigated') })
      }
    }
    const onGone = (): void => {
      if (disposed) return
      readyRef.current = false
      probeReadyRef.current = false
      setFrameReady(false)
    }
    webview.addEventListener('dom-ready', onReady)
    webview.addEventListener('did-stop-loading', onReady)
    webview.addEventListener('did-start-loading', onStartLoading)
    webview.addEventListener('did-navigate', onNavigate)
    webview.addEventListener('render-process-gone', onGone)
    webview.addEventListener('destroyed', onGone)
    return () => {
      disposed = true
      probeReadyRef.current = false
      webview.removeEventListener('dom-ready', onReady)
      webview.removeEventListener('did-stop-loading', onReady)
      webview.removeEventListener('did-start-loading', onStartLoading)
      webview.removeEventListener('did-navigate', onNavigate)
      webview.removeEventListener('render-process-gone', onGone)
      webview.removeEventListener('destroyed', onGone)
    }
  }, [webview, t])

  const pageInfo = (shot: Snapshot): PageInfo => ({
    url: url === '' ? shot.page.url : url,
    title: title === '' ? shot.page.title : title,
    viewport: shot.page.viewport,
  })

  async function captureSnapshot(): Promise<Snapshot | null> {
    const element = webviewRef.current
    const stage = stageRef.current
    if (element === null || !readyRef.current || stage === null) return null
    let screenshotError = ''
    try {
      let dataUrl = ''
      try {
        const loaded = await element.executeJavaScript('typeof window.html2canvas === "function"', true)
        if (loaded !== true) await element.executeJavaScript(html2canvasSource, true)
        const result = await withTimeout(
          guestCall<{ ok: boolean; dataUrl?: string; error?: string }>('captureViewport'), 15000, 'page screenshot',
        )
        if (result !== null && result.ok && typeof result.dataUrl === 'string' && result.dataUrl !== '') {
          dataUrl = result.dataUrl
        } else {
          screenshotError = result?.error ?? 'page screenshot failed'
        }
      } catch (error) {
        screenshotError = messageOf(error)
      }
      if (dataUrl === '') {
        // Electron 44's webview.capturePage can hang on a tall guest; html2canvas is the reliable path.
        const native = await withTimeout(element.capturePage(), 2500, 'webview screenshot')
        dataUrl = native.toDataURL()
      }
      const image = await loadImage(dataUrl)
      const viewport = await guestCall<{ width: number; height: number; dpr: number }>('viewport')
      const width = stage.clientWidth
      const height = stage.clientHeight
      const shot: Snapshot = {
        dataUrl,
        image,
        width,
        height,
        page: {
          url,
          title,
          viewport: viewport ?? { width, height, dpr: window.devicePixelRatio },
        },
      }
      snapshotRef.current = shot
      setSnapshot(shot)
      return shot
    } catch (error) {
      const detail = screenshotError === '' ? messageOf(error) : `${messageOf(error)} (${screenshotError})`
      setNotice({ level: 'error', text: t('snapshot.failed', { message: detail }) })
      return null
    }
  }

  function scheduleRecapture(delay = 160): void {
    if (recaptureTimerRef.current !== null) clearTimeout(recaptureTimerRef.current)
    recaptureTimerRef.current = window.setTimeout(() => {
      recaptureTimerRef.current = null
      if (designRef.current) void captureSnapshot()
    }, delay)
  }
  recaptureRef.current = () => { void captureSnapshot() }

  useEffect(() => {
    if (!design || stageRef.current === null) return
    const observer = new ResizeObserver(() => { scheduleRecapture(200) })
    observer.observe(stageRef.current)
    return () => { observer.disconnect() }
  }, [design])

  useEffect(() => () => {
    if (recaptureTimerRef.current !== null) clearTimeout(recaptureTimerRef.current)
  }, [])

  function setDragState(next: DragState | null): void {
    dragRef.current = next
    setDrag(next)
  }

  function pageFromState(): PageInfo {
    const shot = snapshotRef.current
    if (shot !== null) return pageInfo(shot)
    return {
      url,
      title,
      viewport: { width: viewport?.width ?? 0, height: viewport?.height ?? 0, dpr: window.devicePixelRatio },
    }
  }

  function renderNoteImage(stored: StoredNote): ChatImage | undefined {
    const shot = snapshotRef.current
    if (shot === null) return undefined
    const rawBounds = noteBounds(stored)
    const bounds = rawBounds === null || rawBounds.width < 1 || rawBounds.height < 1
      ? { x: 0, y: 0, width: shot.width, height: shot.height }
      : rawBounds
    const crop = clampRect(padRect(bounds, 16), shot.width, shot.height)
    const scaleX = shot.image.naturalWidth / shot.width
    const scaleY = shot.image.naturalHeight / shot.height
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(crop.width * scaleX))
    canvas.height = Math.max(1, Math.round(crop.height * scaleY))
    const context = canvas.getContext('2d')
    if (context === null) return undefined
    context.drawImage(shot.image, crop.x * scaleX, crop.y * scaleY, crop.width * scaleX, crop.height * scaleY, 0, 0, canvas.width, canvas.height)
    context.save()
    context.scale(scaleX, scaleY)
    context.translate(-crop.x, -crop.y)
    context.strokeStyle = COLOR_INK
    context.lineWidth = 3
    context.lineCap = 'round'
    context.lineJoin = 'round'
    for (const mark of stored.marks) drawMarkPath(context, mark)
    if (stored.area !== undefined) {
      context.setLineDash([8, 5])
      context.strokeRect(stored.area.x, stored.area.y, stored.area.width, stored.area.height)
    }
    context.restore()
    return { name: `design-note-${stored.id}.png`, dataUrl: canvas.toDataURL('image/png') }
  }

  function withImage(stored: StoredNote): StoredNote {
    if (stored.image !== undefined) return stored
    const image = renderNoteImage(stored)
    return image === undefined ? stored : { ...stored, image }
  }

  function dispatchToChat(notes: readonly StoredNote[], action: ChatAction): void {
    const prepared = notes.map(withImage)
    const page = pageFromState()
    const text = buildDesignPrompt(prepared, page)
    const images = prepared.flatMap((item, index) => item.image === undefined ? [] : [{ ...item.image, name: `design-note-${index + 1}.png` }])
    designChatMailbox.enqueue(sessionId, { text, images, action })
    setNotice({ level: 'info', text: action === 'send' ? t('note.sent') : t('note.inserted') })
  }

  function pushPending(stored: StoredNote): void {
    const prepared = withImage(stored)
    setPending(current => [...current, prepared])
    if (pendingPageRef.current === null) {
      const page = pageFromState()
      pendingPageRef.current = page
      setPendingPage(page)
    }
  }

  function newNote(input: {
    readonly targets?: readonly ElementInfo[]
    readonly area?: Rect
    readonly areaElements?: readonly ElementInfo[]
    readonly marks?: readonly Mark[]
  }): StoredNote {
    const targets = input.targets ?? []
    const marks = input.marks ?? []
    const bounds = unionRects([
      ...targets.map(target => target.rect),
      ...(input.area === undefined ? [] : [input.area]),
      ...marks.map(markBounds),
    ])
    return {
      id: nextId('design-note'),
      targets,
      ...(input.area === undefined ? {} : { area: input.area }),
      ...(input.areaElements === undefined ? {} : { areaElements: input.areaElements }),
      marks,
      text: '',
      cssEdits: [],
      textEdits: [],
      anchor: bounds === null ? { ...lastPointerRef.current } : noteAnchor(bounds),
    }
  }

  function openNewNote(factory: () => StoredNote): void {
    const current = noteRef.current
    if (current !== null && noteHasContent(current)) pushPending(current)
    const next = factory()
    noteRef.current = next
    setNote(next)
    setHover(null)
    setShowCss(false)
    setInlineEdit(null)
  }

  function closeActiveNote(): void {
    const current = noteRef.current
    if (current !== null && noteHasContent(current)) pushPending(current)
    noteRef.current = null
    setNote(null)
    setHover(null)
    setShowCss(false)
    setInlineEdit(null)
  }

  async function enterDesign(): Promise<void> {
    try {
    if (webview === null) {
      setNotice({ level: 'info', text: t('env.webOnly') })
      return
    }
    if (!readyRef.current) {
      setNotice({ level: 'info', text: t('env.waiting') })
      return
    }
    const shot = await captureSnapshot()
    if (shot === null) return
    setDesign(true)
    setTool('select')
    setNote(null)
    noteRef.current = null
    setHover(null)
    setShowCss(false)
    setInlineEdit(null)
    setDragState(null)
    window.setTimeout(() => { overlayRef.current?.focus({ preventScroll: true }) }, 60)
    await new Promise<void>(resolve => { window.setTimeout(() => { resolve() }, 120) })
    const stage = stageRef.current
    if (stage !== null && stage.clientWidth > 0 && stage.clientHeight > 0) {
      const samples: [number, number][] = [[0.5, 0.5], [0.5, 0.3], [0.35, 0.45], [0.65, 0.45], [0.5, 0.7], [0.25, 0.25], [0.2, 0.2], [0.35, 0.2], [0.6, 0.2], [0.2, 0.35], [0.15, 0.15], [0.75, 0.25], [0.1, 0.3]]
      let fallback: ElementInfo | null = null
      for (const [fx, fy] of samples) {
        const info = await guestCall<ElementInfo>('describeAt', stage.clientWidth * fx, stage.clientHeight * fy)
        if (info === null) continue
        if (info.tag !== 'html' && info.tag !== 'body') { setHover(info); return }
        if (fallback === null) fallback = info
      }
      if (fallback !== null) setHover(fallback)
    }
    } catch (error) {
      setNotice({ level: 'error', text: t('notice.enterFailed', { message: messageOf(error) }) })
    }
  }

  function exitDesign(): void {
    if (inlineEditRef.current !== null) {
      setInlineEdit(null)
      inlineEditRef.current = null
    }
    if (designRef.current && recaptureTimerRef.current !== null) {
      clearTimeout(recaptureTimerRef.current)
      recaptureTimerRef.current = null
    }
    setDesign(false)
    setNote(null)
    noteRef.current = null
    setHover(null)
    setShowCss(false)
    setDragState(null)
    setSnapshot(null)
    snapshotRef.current = null
  }

  async function addTarget(target: ElementInfo, additive: boolean): Promise<void> {
    const current = noteRef.current
    if (current === null) {
      const next = newNote({ targets: [target] })
      noteRef.current = next
      setNote(next)
      return
    }
    if (!additive) {
      if (noteHasContent(current)) pushPending(current)
      const next = newNote({ targets: [target] })
      noteRef.current = next
      setNote(next)
      setShowCss(false)
      setInlineEdit(null)
      return
    }
    if (current.targets.some(item => item.ref === target.ref)) return
    const targets = [...current.targets, target]
    const bounds = unionRects(targets.map(item => item.rect))
    const next: StoredNote = { ...current, targets, anchor: bounds === null ? current.anchor : noteAnchor(bounds) }
    noteRef.current = next
    setNote(next)
  }

  async function handleElementClick(point: Point, shiftKey: boolean, altKey: boolean): Promise<void> {
    const info = await guestCall<ElementInfo>('describeAt', point.x, point.y)
    if (info === null) return
    if (altKey && !shiftKey) {
      const current = noteRef.current
      if (current !== null) {
        await addTarget(info, true)
        return
      }
      const reference = newNote({ targets: [info] })
      const withText: StoredNote = { ...reference, text: 'Use this element as the reference for my next change.' }
      dispatchToChat([withText], 'insert')
      return
    }
    await addTarget(info, shiftKey)
  }

  async function createAreaNote(rect: Rect): Promise<void> {
    const elements = await guestCall<ElementInfo[]>('area', rect.x, rect.y, rect.width, rect.height)
    openNewNote(() => newNote({ area: rect, areaElements: elements ?? [] }))
  }

  function addMark(mark: Mark): void {
    const current = noteRef.current
    if (current !== null) {
      const next: StoredNote = { ...current, marks: [...current.marks, mark] }
      noteRef.current = next
      setNote(next)
      return
    }
    const next = newNote({ marks: [mark] })
    noteRef.current = next
    setNote(next)
  }

  function pointFromEvent(event: ReactPointerEvent<HTMLDivElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(event.clientX - bounds.left, bounds.width)),
      y: Math.max(0, Math.min(event.clientY - bounds.top, bounds.height)),
    }
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return
    event.currentTarget.focus({ preventScroll: true })
    if (inlineEditRef.current !== null) {
      void saveInlineEdit()
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    lastPointerRef.current = point
    const next: DragState = {
      kind: toolRef.current === 'select' ? 'click' : toolRef.current,
      start: point,
      current: point,
      points: toolRef.current === 'draw' ? [point] : [],
      moved: false,
      pointerId: event.pointerId,
      lockAxis: event.shiftKey,
      fromCenter: event.altKey,
    }
    setDragState(next)
    if (hoverRef.current !== null) setHover(null)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>): void {
    const point = pointFromEvent(event)
    lastPointerRef.current = point
    const active = dragRef.current
    if (active !== null) {
      const moved = active.moved || Math.hypot(point.x - active.start.x, point.y - active.start.y) > 4
      setDragState({
        ...active,
        current: point,
        moved,
        points: active.kind === 'draw' ? [...active.points, point] : active.points,
      })
      return
    }
    if (toolRef.current !== 'select' || designRef.current === false) return
    const now = performance.now()
    if (now - hoverAtRef.current < 45) return
    hoverAtRef.current = now
    void guestCall<ElementInfo>('describeAt', point.x, point.y).then(info => {
      if (designRef.current && toolRef.current === 'select' && dragRef.current === null) setHover(info)
    })
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>): void {
    const active = dragRef.current
    if (active === null) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    setDragState(null)
    if (active.kind === 'click') {
      void handleElementClick(point, active.lockAxis, active.fromCenter)
      return
    }
    if (active.kind === 'draw') {
      if (active.points.length > 2 && active.moved) addMark({ id: nextId('mark'), kind: 'draw', points: active.points })
      return
    }
    if (!active.moved) return
    const { from, to } = shapeEndpoints({ ...active, current: point })
    addMark({ id: nextId('mark'), kind: 'shape', shape: active.kind, from, to })
  }

  function onPointerLeave(): void {
    if (dragRef.current === null) setHover(null)
  }

  async function handleDoubleClick(point: Point): Promise<void> {
    const info = await guestCall<ElementInfo>('describeAt', point.x, point.y)
    if (info === null || !info.editableText) return
    const current = noteRef.current
    if (current === null || !current.targets.some(target => target.ref === info.ref)) {
      await addTarget(info, current !== null && current.targets.length > 0)
    }
    const fontSize = info.computed['font-size']
    setInlineEdit({
      ref: info.ref,
      rect: info.rect,
      original: info.text,
      value: info.text,
      targetLabel: elementLabel(info),
      ...(fontSize === undefined ? {} : { fontSize }),
    })
  }

  function updateActiveNote(updater: (current: StoredNote) => StoredNote): void {
    const current = noteRef.current
    if (current === null) return
    const next = updater(current)
    noteRef.current = next
    setNote(next)
  }

  async function saveInlineEdit(): Promise<void> {
    const edit = inlineEditRef.current
    if (edit === null) return
    inlineEditRef.current = null
    setInlineEdit(null)
    const value = edit.value.trim()
    if (value === '' || value === edit.original) return
    const ok = await guestCall<boolean>('applyText', edit.ref, value)
    if (ok !== true) {
      setNotice({ level: 'error', text: t('notice.textEditFailed') })
      return
    }
    updateActiveNote(current => ({
      ...current,
      textEdits: [...current.textEdits.filter(item => item.ref !== edit.ref), {
        ref: edit.ref, target: edit.targetLabel, before: edit.original, after: value,
      }],
    }))
    scheduleRecapture(80)
  }

  function cancelInlineEdit(): void {
    inlineEditRef.current = null
    setInlineEdit(null)
  }

  function onInlineKeyDown(event: ReactKeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') {
      event.preventDefault()
      void saveInlineEdit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancelInlineEdit()
    }
  }

  function applyCssEdit(property: string, value: string): void {
    const current = noteRef.current
    const target = current?.targets.length === 1 ? current.targets[0] : undefined
    if (current === null || target === undefined) return
    const before = target.inspectorStyles[property] ?? ''
    const others = current.cssEdits.filter(edit => !(edit.ref === target.ref && edit.property === property))
    const cssEdits = value === before ? others : [...others, { ref: target.ref, target: `<${elementLabel(target)}>`, property, before, after: value }]
    const next = { ...current, cssEdits }
    noteRef.current = next
    setNote(next)
    void guestCall<boolean>('applyStyle', target.ref, property, value).then(applied => {
      if (applied === true) scheduleRecapture(120)
    })
  }

  async function resetCss(): Promise<void> {
    const current = noteRef.current
    if (current === null) return
    const refs = new Set(current.cssEdits.map(edit => edit.ref))
    for (const ref of refs) await guestCall<boolean>('resetStyles', ref)
    updateActiveNote(node => ({ ...node, cssEdits: [] }))
    scheduleRecapture(80)
  }

  function addActiveNoteToPending(): void {
    const current = noteRef.current
    if (current === null || !noteHasContent(current)) return
    pushPending(current)
    noteRef.current = null
    setNote(null)
    setShowCss(false)
    setInlineEdit(null)
    setHover(null)
  }

  function sendActiveNote(): void {
    const current = noteRef.current
    if (current === null || !noteHasContent(current)) return
    if (batchRef.current) {
      addActiveNoteToPending()
      return
    }
    dispatchToChat([current], 'send')
    noteRef.current = null
    setNote(null)
    setShowCss(false)
    setInlineEdit(null)
    setHover(null)
  }

  function insertActiveNote(): void {
    const current = noteRef.current
    if (current === null || !noteHasContent(current)) return
    dispatchToChat([current], 'insert')
    noteRef.current = null
    setNote(null)
    setShowCss(false)
    setInlineEdit(null)
    setHover(null)
  }

  function onNoteKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>): void {
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'l') {
      event.preventDefault()
      insertActiveNote()
      return
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      sendActiveNote()
    }
  }

  function removePending(id: string): void {
    setPending(current => {
      const next = current.filter(item => item.id !== id)
      if (next.length === 0) {
        pendingPageRef.current = null
        setPendingPage(null)
        setShowPending(false)
      }
      return next
    })
  }

  function clearPending(): void {
    setPending([])
    setPendingPage(null)
    pendingPageRef.current = null
    setShowPending(false)
  }

  function sendPending(): void {
    const current = pendingRef.current
    if (current.length === 0) return
    const savedPage = pendingPageRef.current
    const prepared = current.map(withImage)
    const text = buildDesignPrompt(prepared, savedPage ?? pageFromState())
    const images = prepared.flatMap((item, index) => item.image === undefined ? [] : [{ ...item.image, name: `design-note-${index + 1}.png` }])
    designChatMailbox.enqueue(sessionId, { text, images, action: 'send' })
    setPending([])
    setPendingPage(null)
    pendingPageRef.current = null
    setShowPending(false)
    setNotice({ level: 'info', text: t('note.sent') })
    setNote(null)
    noteRef.current = null
    setShowCss(false)
    exitDesign()
  }

  function undoMark(): void {
    const current = noteRef.current
    if (current === null || current.marks.length === 0) return
    updateActiveNote(node => ({ ...node, marks: node.marks.slice(0, -1) }))
  }

  async function moveHighlight(direction: 'parent' | 'child'): Promise<void> {
    const current = hoverRef.current ?? noteRef.current?.targets.at(-1) ?? null
    if (current === null) return
    const point = lastPointerRef.current
    const info = direction === 'parent'
      ? await guestCall<ElementInfo>('parent', current.ref)
      : await guestCall<ElementInfo>('child', current.ref, point.x, point.y)
    if (info !== null) setHover(info)
  }

  keyHandlerRef.current = (event: KeyboardEvent): void => {
    if (!designRef.current) return
    const editing = isTextEntry(event.target)
    if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'd') {
      event.preventDefault()
      exitDesign()
      return
    }
    if (event.key === 'Escape') {
      if (inlineEditRef.current !== null) {
        event.preventDefault()
        cancelInlineEdit()
        return
      }
      if (dragRef.current !== null) {
        event.preventDefault()
        setDragState(null)
        return
      }
      if (noteRef.current !== null) {
        event.preventDefault()
        closeActiveNote()
        return
      }
      event.preventDefault()
      exitDesign()
      return
    }
    if (editing) return
    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      undoMark()
      return
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      void moveHighlight(event.key === 'ArrowUp' ? 'parent' : 'child')
      return
    }
    if ((event.key === 'Enter' || event.key === ' ') && hoverRef.current !== null) {
      event.preventDefault()
      void addTarget(hoverRef.current, event.shiftKey)
    }
  }

  useEffect(() => {
    const listener = (event: KeyboardEvent): void => {
      if (designRef.current) {
        keyHandlerRef.current(event)
        return
      }
      if (isTextEntry(event.target)) return
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'd') {
        const root = stageRef.current
        if (root === null || root.getClientRects().length === 0) return
        event.preventDefault()
        void enterDesign()
      }
    }
    window.addEventListener('keydown', listener, true)
    return () => { window.removeEventListener('keydown', listener, true) }
  }, [design, webview, url, title, viewport])

  function startDictation(): void {
    if (dictationRef.current !== null) {
      dictationRef.current.stop()
      return
    }
    const scope = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const Recognition = scope.SpeechRecognition ?? scope.webkitSpeechRecognition
    if (typeof Recognition !== 'function') {
      setNotice({ level: 'info', text: t('notice.dictationUnavailable') })
      return
    }
    const recognition = new Recognition()
    recognition.lang = navigator.language || 'zh-CN'
    recognition.continuous = true
    recognition.interimResults = true
    dictationBaseRef.current = noteRef.current?.text ?? ''
    recognition.onresult = (event) => {
      let transcript = ''
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index]
        if (result !== undefined) transcript += result[0]?.transcript ?? ''
      }
      const next = dictationBaseRef.current + transcript
      updateActiveNote(current => ({ ...current, text: next }))
    }
    recognition.onerror = (event) => {
      setNotice({ level: 'error', text: t('notice.dictationFailed', { message: event.error ?? 'unknown error' }) })
    }
    recognition.onend = () => {
      dictationRef.current = null
      setDictating(false)
    }
    dictationRef.current = recognition
    setDictating(true)
    try { recognition.start() } catch (error) {
      dictationRef.current = null
      setDictating(false)
      setNotice({ level: 'error', text: messageOf(error) })
    }
  }

  useEffect(() => () => {
    dictationRef.current?.stop()
    dictationRef.current = null
  }, [])

  useEffect(() => {
    if (inlineEdit === null) return
    const timer = window.setTimeout(() => {
      inlineInputRef.current?.focus()
      inlineInputRef.current?.select()
    }, 0)
    return () => { window.clearTimeout(timer) }
  }, [inlineEdit])

  useEffect(() => {
    if (design && inlineEdit === null && overlayRef.current !== null) overlayRef.current.focus({ preventScroll: true })
  }, [design])

  const selected = note?.targets ?? []
  const activeMarks = note?.marks ?? []
  const activeArea = note?.area ?? null
  const dragMark = useMemo<Mark | null>(() => {
    if (drag === null || !drag.moved) return null
    if (drag.kind === 'draw') return drag.points.length > 1 ? { id: 'drag', kind: 'draw', points: drag.points } : null
    if (drag.kind === 'click') return null
    const { from, to } = shapeEndpoints(drag)
    return { id: 'drag', kind: 'shape', shape: drag.kind, from, to }
  }, [drag])
  const dragArea = drag !== null && drag.kind === 'click' && drag.moved
    ? rectFromPoints(drag.start, drag.current, { lockAxis: drag.lockAxis, fromCenter: drag.fromCenter })
    : null
  const singleTarget = note !== null && note.targets.length === 1 ? note.targets[0] : undefined
  const overlay: OverlayState = {
    active: design,
    hover,
    selected,
    area: activeArea,
    marks: [...pending.flatMap(item => item.marks), ...activeMarks, ...(dragMark === null ? [] : [dragMark])],
    pins: pending.map((item, index) => ({ point: item.anchor, index: index + 1 })),
    drag,
    inlineEdit,
  }
  const overlayRefValue = overlay

  if (viewport === null) return null

  return (
    <div className="dm-root dm-surface" ref={stageRef} style={{ left: viewport.left, top: viewport.top, width: viewport.width, height: viewport.height }}>
      {notice !== null ? <div className="dm-notice dm-floatNotice" data-level={notice.level} role="status">{notice.text}</div> : null}
      {toolbar !== null ? createPortal(
        <div className="dm-toolbarExtras">
          <DeviceToolbar t={t} device={device} viewport={viewport} disabled={design} onChange={onDeviceChange} />
          <button type="button" className="dm-btn dm-iconBtn dm-annotateToggle" aria-label={t('action.annotate')} title={t('action.annotate')}
            aria-pressed={design} disabled={!design && !frameReady}
            onClick={() => { if (designRef.current) exitDesign(); else void enterDesign() }}>
            <ModeGlyph name="annotate" />
          </button>
        </div>,
        toolbar,
      ) : null}
      {design && snapshot !== null ? (
        <>
<img className="dm-freeze" src={snapshot.dataUrl} alt="" draggable={false} />
            <div
              className="dm-overlay"
              ref={overlayRef}
              data-tool={tool}
              data-dragging={drag !== null && drag.moved ? 'true' : 'false'}
              tabIndex={-1}
              aria-label={t('note.title')}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => { setDragState(null) }}
              onPointerLeave={onPointerLeave}
              onDoubleClick={event => {
                const bounds = event.currentTarget.getBoundingClientRect()
                void handleDoubleClick({ x: event.clientX - bounds.left, y: event.clientY - bounds.top })
              }}
            >
              <svg className="dm-svg" aria-hidden="true">
                {overlayRefValue.marks.map((mark, index) => renderMarkElement(mark, mark.id === 'drag' ? 'drag' : `${mark.id}-${index}`))}
              </svg>
              {hover !== null && hover.rect.width > 0 && hover.rect.height > 0 ? (
                <div className="dm-highlight" style={{ left: hover.rect.x, top: hover.rect.y, width: hover.rect.width, height: hover.rect.height }}>
                  <span className="dm-highlightTag">{`<${elementLabel(hover)}>`}</span>
                </div>
              ) : null}
              {selected.map(target => (
                <div key={target.ref} className="dm-selected" style={{ left: target.rect.x, top: target.rect.y, width: target.rect.width, height: target.rect.height }} />
              ))}
              {overlayRefValue.area !== null ? (
                <div className="dm-areaBox" style={{ left: overlayRefValue.area.x, top: overlayRefValue.area.y, width: overlayRefValue.area.width, height: overlayRefValue.area.height }} />
              ) : null}
              {dragArea !== null ? (
                <div className="dm-areaBox" style={{ left: dragArea.x, top: dragArea.y, width: dragArea.width, height: dragArea.height }} />
              ) : null}
              {overlayRefValue.pins.map(pin => (
                <div key={pin.index} className="dm-pin" style={{ left: pin.point.x, top: pin.point.y }}>{pin.index}</div>
              ))}
              {inlineEdit !== null ? (
                <input
                  ref={inlineInputRef}
                  className="dm-editInput"
                  aria-label={t('note.textEditLabel')}
                  value={inlineEdit.value}
                  onChange={event => { setInlineEdit(current => current === null ? current : { ...current, value: event.currentTarget.value }) }}
                  onKeyDown={onInlineKeyDown}
                  onPointerDown={event => { event.stopPropagation() }}
                  onDoubleClick={event => { event.stopPropagation() }}
                  style={{
                    left: inlineEdit.rect.x,
                    top: inlineEdit.rect.y,
                    width: Math.max(inlineEdit.rect.width, 36),
                    height: Math.max(inlineEdit.rect.height, 20),
                    ...(inlineEdit.fontSize === undefined ? {} : { fontSize: inlineEdit.fontSize }),
                  }}
                />
              ) : null}
            </div>
        </>
      ) : null}
      {design ? (
        <div className="dm-tools dm-floatTools" role="group" aria-label={t('note.title')}>
          {(['select', 'draw', 'rectangle', 'ellipse', 'arrow'] as const).map(item => (
            <button key={item} type="button" className="dm-btn dm-iconBtn" aria-label={t(TOOL_LABEL_KEYS[item])} title={t(TOOL_LABEL_KEYS[item])} aria-pressed={tool === item} data-active={tool === item}
              onClick={() => { setTool(item); if (item !== 'select') setHover(null) }}>
              <ModeGlyph name={item} />
            </button>
          ))}
          <span className="dm-spacer" />
          <button type="button" className="dm-btn dm-iconBtn" aria-label={t('action.refreshSnapshot')} title={t('action.refreshSnapshot')} onClick={() => { void recaptureRef.current() }}><ModeGlyph name="reload" /></button>
          <button type="button" className="dm-btn dm-iconBtn" aria-label={t('action.exit')} title={t('action.exit')} onClick={exitDesign}><ModeGlyph name="check" /></button>
        </div>
      ) : null}
      {design && note !== null ? (
        <div className="dm-note" aria-label={t('note.title')}>
          <div className="dm-noteHeader">
            <div className="dm-chips">
              {note.targets.map(target => (
                <span key={target.ref} className="dm-chip" title={`<${elementLabel(target)}>`}>
                  <span className="dm-chipText">{`<${elementLabel(target)}>`}</span>
                  <button type="button" className="dm-chipX" aria-label={t('action.remove')} onClick={() => {
                    updateActiveNote(current => {
                      const targets = current.targets.filter(item => item.ref !== target.ref)
                      return { ...current, targets }
                    })
                  }}>×</button>
                </span>
              ))}
              {note.area !== undefined ? <span className="dm-chip"><span className="dm-chipText">{t('note.area', { width: Math.round(note.area.width), height: Math.round(note.area.height) })}</span></span> : null}
            </div>
            <button type="button" className="dm-btn dm-iconBtn" aria-label={t('action.remove')} title={t('action.remove')} onClick={closeActiveNote}><ModeGlyph name="close" /></button>
          </div>
          {note.textEdits.map(edit => (
            <div key={edit.ref} className="dm-muted">
              <span className="dm-editLabel">{t('note.textEditLabel')}: </span>
              <span className="dm-editValue">{`“${edit.before}” → “${edit.after}”`}</span>
            </div>
          ))}
          <textarea
            className="dm-textarea"
            aria-label={t('note.title')}
            placeholder={t('note.placeholder')}
            value={note.text}
            onChange={event => { updateActiveNote(current => ({ ...current, text: event.currentTarget.value })) }}
            onKeyDown={onNoteKeyDown}
            rows={2}
          />
          <div className="dm-noteFooter">
            <button type="button" className="dm-btn dm-btnPrimary" disabled={!noteHasContent(note)} onClick={sendActiveNote}>
              {batch ? t('action.addNote') : t('action.sendNote')}
            </button>
            <button type="button" className="dm-btn" disabled={!noteHasContent(note)} onClick={insertActiveNote}>{t('action.addToChat')}</button>
            <button type="button" className="dm-btn dm-iconBtn" onClick={startDictation} aria-pressed={dictating} aria-label={dictating ? t('action.stopDictate') : t('action.dictate')} title={dictating ? t('action.stopDictate') : t('action.dictate')}><ModeGlyph name="mic" /></button>
            <span className="dm-spacer" />
            <label className="dm-switch" title={t('note.batchHint')}>
              <input type="checkbox" checked={batch} onChange={event => { setBatch(event.currentTarget.checked) }} />
              {t('note.batch')}
            </label>
          </div>
          {singleTarget !== undefined ? (
            <>
              <button type="button" className="dm-btn" aria-expanded={showCss} onClick={() => { setShowCss(value => !value) }}>
                {showCss ? t('action.hideCss') : t('action.editCss')}
              </button>
              {showCss ? (
                <>
                  <div className="dm-cssGrid">
                    {CSS_EDITABLE_PROPERTIES.map(item => {
                      const edit = note.cssEdits.find(entry => entry.ref === singleTarget.ref && entry.property === item.property)
                      const value = edit?.after ?? singleTarget.inspectorStyles[item.property] ?? ''
                      return (
                        <div key={item.property} className={edit === undefined ? undefined : 'dm-cssRowChanged'} style={{ display: 'contents' }}>
                          <label className="dm-cssLabel" htmlFor={`dm-css-${item.property}`}>{item.property}</label>
                          <input
                            id={`dm-css-${item.property}`}
                            className="dm-cssInput"
                            value={value}
                            spellCheck={false}
                            onChange={event => { applyCssEdit(item.property, event.currentTarget.value) }}
                          />
                        </div>
                      )
                    })}
                  </div>
                  <div className="dm-noteFooter">
                    <button type="button" className="dm-btn" disabled={note.cssEdits.length === 0} onClick={() => { void resetCss() }}>{t('action.resetCss')}</button>
                  </div>
                </>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
      {pending.length > 0 ? (
        <>
          {showPending ? (
            <div className="dm-pendingPanel" role="dialog" aria-label={t('pending.title', { count: pending.length })}>
              {pending.map((item, index) => (
                <div key={item.id} className="dm-pendingItem">
                  <span className="dm-pendingIndex">{index + 1}</span>
                  <div className="dm-pendingBody">
                    <div className="dm-pendingText">{item.text === '' ? targetSummary(item) : item.text}</div>
                    <div className="dm-pendingTarget">{targetSummary(item)}</div>
                  </div>
                  <button type="button" className="dm-btn dm-btnDanger" aria-label={t('action.remove')} title={t('action.remove')} onClick={() => { removePending(item.id) }}>×</button>
                </div>
              ))}
            </div>
          ) : null}
          <div className="dm-pendingBar dm-floatPending" style={{ top: design ? 8 : 40 }}>
            <button type="button" className="dm-btn" aria-expanded={showPending} onClick={() => { setShowPending(value => !value) }}>
              {t('pending.title', { count: pending.length })}
            </button>
            <span className="dm-spacer" />
            <button type="button" className="dm-btn dm-btnPrimary" onClick={sendPending}>{t('pending.sendAll', { count: pending.length })}</button>
            <button type="button" className="dm-btn" onClick={clearPending}>{t('action.clearAll')}</button>
          </div>
        </>
      ) : null}
    </div>
  )
}


function DeviceToolbar({
  t, device, viewport, disabled, onChange,
}: {
  readonly t: Translate
  readonly device: DeviceViewport | null
  readonly viewport: { readonly width: number; readonly height: number }
  readonly disabled: boolean
  readonly onChange: (next: DeviceViewport | null) => void
}): ReactNode {
  const [open, setOpen] = useState(false)
  const [widthDraft, setWidthDraft] = useState(device === null ? '' : String(device.width))
  const [heightDraft, setHeightDraft] = useState(device === null ? '' : String(device.height))

  useEffect(() => {
    setWidthDraft(device === null ? '' : String(device.width))
    setHeightDraft(device === null ? '' : String(device.height))
  }, [device?.width, device?.height])

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const applyDraft = (): void => {
    const width = Number(widthDraft)
    const height = Number(heightDraft)
    if (Number.isFinite(width) && Number.isFinite(height) && width >= 120 && height >= 120 && width <= 4000 && height <= 4000) {
      onChange({ width: Math.round(width), height: Math.round(height) })
      setOpen(false)
    } else {
      setWidthDraft(device === null ? '' : String(device.width))
      setHeightDraft(device === null ? '' : String(device.height))
    }
  }

  const rotate = (): void => {
    if (device === null) return
    onChange({ width: device.height, height: device.width })
    setOpen(false)
  }

  const select = (next: DeviceViewport | null): void => {
    onChange(next)
    setOpen(false)
  }

  return (
    <div className="dm-device">
      <button type="button" className="dm-btn dm-iconBtn dm-deviceToggle" disabled={disabled} aria-expanded={open}
        aria-label={device === null ? t('device.button') : `${t('device.button')} ${device.width}×${device.height}`}
        title={device === null ? t('device.button') : `${device.width} × ${device.height}`}
        onClick={() => { setOpen(value => !value) }}>
        <ModeGlyph name="device" />
      </button>
      {open ? (
        <div className="dm-devicePanel" role="group" aria-label={t('device.label')}>
          <button type="button" className="dm-deviceRow" aria-pressed={device === null} onClick={() => { select(null) }}>
            <span>{t('device.responsive')}</span>
            <span className="dm-deviceDims">{Math.round(viewport.width)}×{Math.round(viewport.height)}</span>
          </button>
          {DEVICE_PRESETS.map(preset => (
            <button key={preset.id} type="button" className="dm-deviceRow"
              aria-pressed={device !== null && device.width === preset.width && device.height === preset.height}
              onClick={() => { select({ width: preset.width, height: preset.height }) }}>
              <span>{preset.label}</span>
              <span className="dm-deviceDims">{preset.width}×{preset.height}</span>
            </button>
          ))}
          <div className="dm-deviceCustom">
            <input type="number" inputMode="numeric" className="dm-deviceInput" aria-label={t('device.width')}
              value={widthDraft} onChange={event => { setWidthDraft(event.currentTarget.value) }}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applyDraft() } }} />
            <span className="dm-deviceTimes">×</span>
            <input type="number" inputMode="numeric" className="dm-deviceInput" aria-label={t('device.height')}
              value={heightDraft} onChange={event => { setHeightDraft(event.currentTarget.value) }}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); applyDraft() } }} />
            <button type="button" className="dm-btn dm-iconBtn" aria-label={t('device.apply')} title={t('device.apply')} onClick={applyDraft}><ModeGlyph name="check" /></button>
            <button type="button" className="dm-btn dm-iconBtn" aria-label={t('device.rotate')} title={t('device.rotate')} disabled={device === null} onClick={rotate}><ModeGlyph name="rotate" /></button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
