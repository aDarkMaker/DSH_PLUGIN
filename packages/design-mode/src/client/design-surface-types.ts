import type { ChatImage, DesignNote, ElementInfo, Mark, PageInfo, Point, Rect } from './protocol.ts'

export interface Snapshot {
  readonly dataUrl: string
  readonly source: 'native' | 'dom'
  readonly image: HTMLImageElement
  readonly width: number
  readonly height: number
  readonly page: PageInfo
}

export interface StoredNote extends DesignNote {
  readonly image?: ChatImage
}

export type Tool = 'select' | 'draw' | 'rectangle' | 'ellipse' | 'arrow'
export type DragKind = 'click' | 'draw' | 'rectangle' | 'ellipse' | 'arrow'

export interface DragState {
  readonly kind: DragKind
  readonly start: Point
  readonly current: Point
  readonly points: readonly Point[]
  readonly moved: boolean
  readonly pointerId: number
  readonly lockAxis: boolean
  readonly fromCenter: boolean
}

export interface InlineEdit {
  readonly ref: string
  readonly rect: Rect
  readonly original: string
  readonly value: string
  readonly targetLabel: string
  readonly fontSize?: string
}

export interface Notice {
  readonly level: 'info' | 'error'
  readonly text: string
}

export interface OverlayState {
  readonly active: boolean
  readonly hover: ElementInfo | null
  readonly selected: readonly ElementInfo[]
  readonly area: Rect | null
  readonly marks: readonly Mark[]
  readonly pins: readonly { readonly point: Point; readonly index: number }[]
  readonly drag: DragState | null
  readonly inlineEdit: InlineEdit | null
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean
  readonly 0?: { readonly transcript?: string }
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number
  readonly results: { readonly length: number; readonly [index: number]: SpeechRecognitionResultLike | undefined }
}

export interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { readonly error?: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

export const COLOR_INK = '#e5484d'

export const TOOL_LABEL_KEYS = {
  select: 'tool.select',
  draw: 'tool.draw',
  rectangle: 'tool.rect',
  ellipse: 'tool.ellipse',
  arrow: 'tool.arrow',
} as const

export type GlyphName = 'back' | 'forward' | 'reload' | 'select' | 'draw' | 'rectangle' | 'ellipse' | 'arrow' | 'close' | 'mic' | 'check' | 'device' | 'rotate' | 'annotate'
