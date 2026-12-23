import type { ReactNode } from 'react'
import { arrowHead, rectFromPoints } from './geometry.ts'
import { elementLabel } from './prompt.ts'
import type { DesignNote, Mark, Point } from './protocol.ts'
import type { DragKind, GlyphName } from './design-surface-types.ts'

export function ModeGlyph({ name }: { name: GlyphName }): ReactNode {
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

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}


export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('snapshot image could not be decoded'))
    image.src = dataUrl
  })
}

export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target.isContentEditable) return true
  return false
}

export function noteHasContent(note: DesignNote): boolean {
  return note.text.trim() !== '' || note.cssEdits.length > 0 || note.textEdits.length > 0 || note.marks.length > 0
}

export function targetSummary(note: DesignNote): string {
  if (note.targets.length > 0) {
    return note.targets.map(target => `<${elementLabel(target)}>`).join('  ')
  }
  if (note.area !== undefined) return `area ${Math.round(note.area.width)} × ${Math.round(note.area.height)}`
  if (note.marks.length > 0) return 'markup'
  return ''
}

export function shapeEndpoints(drag: { start: Point; current: Point; lockAxis: boolean; fromCenter: boolean; kind: DragKind }): { from: Point; to: Point } {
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

export function drawMarkPath(context: CanvasRenderingContext2D, mark: Mark): void {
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

export function renderMarkElement(mark: Mark, key: string): ReactNode {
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
