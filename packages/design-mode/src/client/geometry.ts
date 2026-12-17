import type { DesignNote, Mark, Point, Rect } from './protocol.ts'

export function rectFromPoints(from: Point, to: Point, options?: { lockAxis?: boolean; fromCenter?: boolean }): Rect {
  let end = to
  if (options?.lockAxis === true) {
    const dx = Math.abs(to.x - from.x)
    const dy = Math.abs(to.y - from.y)
    end = dx >= dy ? { x: to.x, y: from.y } : { x: from.x, y: to.y }
  }
  if (options?.fromCenter === true) {
    const rx = Math.abs(end.x - from.x)
    const ry = Math.abs(end.y - from.y)
    return { x: from.x - rx, y: from.y - ry, width: rx * 2, height: ry * 2 }
  }
  return {
    x: Math.min(from.x, end.x),
    y: Math.min(from.y, end.y),
    width: Math.abs(end.x - from.x),
    height: Math.abs(end.y - from.y),
  }
}

export function unionRects(rects: readonly Rect[]): Rect | null {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const rect of rects) {
    left = Math.min(left, rect.x)
    top = Math.min(top, rect.y)
    right = Math.max(right, rect.x + rect.width)
    bottom = Math.max(bottom, rect.y + rect.height)
  }
  if (!Number.isFinite(left)) return null
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
}

export function padRect(rect: Rect, padding: number): Rect {
  return {
    x: rect.x - padding,
    y: rect.y - padding,
    width: rect.width + padding * 2,
    height: rect.height + padding * 2,
  }
}

export function clampRect(rect: Rect, width: number, height: number): Rect {
  const x = Math.max(0, Math.min(rect.x, width))
  const y = Math.max(0, Math.min(rect.y, height))
  return {
    x,
    y,
    width: Math.max(0, Math.min(rect.width - (x - rect.x), width - x)),
    height: Math.max(0, Math.min(rect.height - (y - rect.y), height - y)),
  }
}

export function markBounds(mark: Mark): Rect {
  if (mark.kind === 'draw') {
    const bounds = unionRects(mark.points.map(point => ({ x: point.x, y: point.y, width: 0, height: 0 })))
    return bounds ?? { x: 0, y: 0, width: 0, height: 0 }
  }
  return rectFromPoints(mark.from, mark.to)
}

export function marksBounds(marks: readonly Mark[]): Rect | null {
  return unionRects(marks.map(markBounds))
}

export function noteBounds(note: DesignNote): Rect | null {
  return unionRects([
    ...note.targets.map(target => target.rect),
    ...(note.area === undefined ? [] : [note.area]),
    ...(marksBounds(note.marks) === null ? [] : [marksBounds(note.marks)!]),
  ])
}

export function noteAnchor(rect: Rect): Point {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

export function pointLabel(point: Point): string {
  return `${Math.round(point.x)}, ${Math.round(point.y)}`
}

export function arrowHead(from: Point, to: Point, size = 12): readonly Point[] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const spread = Math.PI / 7
  return [
    { x: to.x - Math.cos(angle - spread) * size, y: to.y - Math.sin(angle - spread) * size },
    { x: to.x, y: to.y },
    { x: to.x - Math.cos(angle + spread) * size, y: to.y - Math.sin(angle + spread) * size },
  ]
}
