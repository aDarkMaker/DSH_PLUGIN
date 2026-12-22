import type { IdeEntry } from '../types.ts'

export const TREE_ROW = 36
export const TREE_INDENT = 10
export const TREE_TRUNK = 2
export const TREE_RADIUS = 3
export const TREE_END = TREE_INDENT - 3
export const TREE_ROW_STEP = 12
export const TREE_PAD = 6
export const TREE_MESSAGE_HEIGHT = 30
export const TREE_MAX_INDENT_DEPTH = 8

export function treeBranchOffset(depth: number): number {
  return depth === 0 || depth >= TREE_MAX_INDENT_DEPTH ? 0 : TREE_ROW_STEP
}

export interface TreeBodyLayout {
  readonly children: readonly TreeChildLayout[]
  readonly height: number
  readonly basePath: string
  readonly reachPath: string | null
  readonly reachLength: number
}

export interface TreeChildLayout {
  readonly entry: IdeEntry
  readonly top: number
  readonly height: number
  readonly center: number
  readonly body: TreeBodyLayout | null
}

function branchPath(center: number): string {
  const radius = Math.min(TREE_RADIUS, TREE_ROW / 2 - 2, TREE_END - TREE_TRUNK - 1)
  return `M ${TREE_TRUNK} ${center - radius} A ${radius} ${radius} 0 0 0 ${TREE_TRUNK + radius} ${center} H ${TREE_END}`
}

function reachMetrics(center: number): { readonly path: string; readonly length: number } {
  const radius = Math.min(TREE_RADIUS, TREE_ROW / 2 - 2, TREE_INDENT - TREE_TRUNK - 8)
  return {
    path: `M ${TREE_TRUNK} 0 V ${center - radius} A ${radius} ${radius} 0 0 0 ${TREE_TRUNK + radius} ${center} H ${TREE_END}`,
    length: center - radius + (Math.PI * radius) / 2 + (TREE_END - TREE_TRUNK - radius),
  }
}

/**
 * Lay out the direct children of one directory as fixed-height blocks.
 * Expanded directories without loaded entries reserve a message row only when an error message exists.
 */
export function layoutTreeBody(
  path: string,
  entries: Readonly<Record<string, readonly IdeEntry[]>>,
  expanded: ReadonlySet<string>,
  activePath: string | null,
  messages?: ReadonlySet<string>,
): TreeBodyLayout | null {
  const list = entries[path]
  if (list === undefined) return null
  if (list.length === 0) {
    return { children: [], height: 0, basePath: '', reachPath: null, reachLength: 0 }
  }

  let cursor = TREE_PAD
  const children: TreeChildLayout[] = []
  for (const entry of list) {
    const isDirectory = entry.kind === 'directory'
    const isExpanded = isDirectory && expanded.has(entry.path)
    const body = isExpanded ? layoutTreeBody(entry.path, entries, expanded, activePath, messages) : null
    const bodyHeight = isExpanded
      ? body?.height ?? (messages?.has(entry.path) === true ? TREE_MESSAGE_HEIGHT : 0)
      : 0
    const height = TREE_ROW + bodyHeight
    children.push({ entry, top: cursor, height, center: cursor + TREE_ROW / 2, body })
    cursor += height
  }

  const height = cursor + TREE_PAD
  const basePath = [
    `M ${TREE_TRUNK} 0 V ${children[children.length - 1]!.center - TREE_RADIUS}`,
    ...children.map(child => branchPath(child.center)),
  ].join(' ')
  const reach = activePath === null
    ? undefined
    : children.find(child => activePath === child.entry.path || activePath.startsWith(`${child.entry.path}/`))

  return {
    children,
    height,
    basePath,
    reachPath: reach === undefined ? null : reachMetrics(reach.center).path,
    reachLength: reach === undefined ? 0 : reachMetrics(reach.center).length,
  }
}
