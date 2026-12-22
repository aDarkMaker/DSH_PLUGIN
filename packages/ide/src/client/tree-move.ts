import type { IdeEntry } from '../types.ts'

export const TREE_DRAG_MIME = 'application/x-gps-ide-tree-entry'

export type TreeMoveBlock = 'same-parent' | 'self-or-descendant' | 'conflict'

function parentDirectory(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? '' : path.slice(0, slash)
}

function entryName(entry: IdeEntry): string {
  return entry.path.slice(entry.path.lastIndexOf('/') + 1)
}

export function moveDestination(entry: IdeEntry, targetDirectory: string): string {
  const name = entryName(entry)
  return targetDirectory === '' ? name : `${targetDirectory}/${name}`
}

export function moveTargetBlock(
  entry: IdeEntry,
  targetDirectory: string,
  targetEntries?: readonly IdeEntry[],
): TreeMoveBlock | null {
  if (parentDirectory(entry.path) === targetDirectory) return 'same-parent'
  if (entry.kind === 'directory'
    && (targetDirectory === entry.path || targetDirectory.startsWith(`${entry.path}/`))) {
    return 'self-or-descendant'
  }
  if (targetEntries?.some(candidate => candidate.name === entryName(entry)) === true) return 'conflict'
  return null
}
