import type { ReactNode } from 'react'
import type { IdeAsset, IdeResult } from '../types.ts'

export interface IdeImagePreviewContext {
  readonly path: string
  readonly extension: string
  readonly sessionId: string
  readonly loadAsset: (signal: AbortSignal) => Promise<IdeResult<IdeAsset>>
}

export interface IdeImagePreviewContribution {
  readonly id: string
  readonly extensions: readonly string[]
  readonly render: (context: IdeImagePreviewContext) => ReactNode
}

interface IdeImagePreviewStore {
  readonly contributions: Map<string, IdeImagePreviewContribution>
  readonly listeners: Set<() => void>
  snapshot: readonly IdeImagePreviewContribution[]
}

const IDE_IMAGE_PREVIEWS_KEY = '__DSH_IDE_IMAGE_PREVIEWS_V1__'

function previewStore(): IdeImagePreviewStore {
  const host = globalThis as typeof globalThis & { [IDE_IMAGE_PREVIEWS_KEY]?: IdeImagePreviewStore }
  if (host[IDE_IMAGE_PREVIEWS_KEY] === undefined) {
    host[IDE_IMAGE_PREVIEWS_KEY] = { contributions: new Map(), listeners: new Set(), snapshot: [] }
  }
  return host[IDE_IMAGE_PREVIEWS_KEY]
}

function refreshSnapshot(store: IdeImagePreviewStore): void {
  store.snapshot = [...store.contributions.values()]
  for (const listener of [...store.listeners]) listener()
}

export function registerIdeImagePreviewContribution(contribution: IdeImagePreviewContribution): () => void {
  const store = previewStore()
  store.contributions.set(contribution.id, contribution)
  refreshSnapshot(store)
  return () => {
    if (store.contributions.get(contribution.id) !== contribution) return
    store.contributions.delete(contribution.id)
    refreshSnapshot(store)
  }
}

export function subscribeIdeImagePreviewContributions(listener: () => void): () => void {
  const store = previewStore()
  store.listeners.add(listener)
  return () => { store.listeners.delete(listener) }
}

export function getIdeImagePreviewContributions(): readonly IdeImagePreviewContribution[] {
  return previewStore().snapshot
}

export function imagePreviewExtension(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase()
}

export function ideImagePreviewFor(
  path: string,
  contributions: readonly IdeImagePreviewContribution[],
): IdeImagePreviewContribution | undefined {
  const extension = imagePreviewExtension(path)
  if (extension === '') return undefined
  return contributions.find(contribution => contribution.extensions.some(value => (
    value.replace(/^\./u, '').toLowerCase() === extension
  )))
}
