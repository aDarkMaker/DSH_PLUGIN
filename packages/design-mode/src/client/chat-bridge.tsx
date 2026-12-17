import { useEffect, useRef } from 'react'
import { designChatMailbox } from './chat.ts'
import type { ChatRequest } from './protocol.ts'

interface InputSnapshot {
  readonly draft: string
  readonly draftRev: number
  readonly phase: string
  readonly attachmentIds: readonly string[]
}

interface UploadState {
  readonly status?: string
}

interface AttachmentView {
  readonly id: string
  readonly kind: string
}

export interface DesignChatBridgeProps {
  readonly sessionId?: string
  readonly useInput?: <T>(selector: (state: InputSnapshot | undefined) => T) => T
  readonly inputActions?: { setDraft(text: string): void }
  readonly keyboard?: { submit(mode: 'queue' | 'steer', source?: 'click' | 'enter'): void }
  readonly addFiles?: (files: readonly File[], directories?: ReadonlySet<File>) => string | null
  readonly useFileUploads?: <T>(selector: (state: Record<string, UploadState | undefined>) => T) => T
  readonly resolveDraftAttachments?: (ids: readonly string[]) => readonly AttachmentView[]
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function waitUntil(predicate: () => boolean, timeoutMs: number): Promise<boolean> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true
    await wait(35)
  }
  return predicate()
}

async function dataUrlFile(image: { name: string; dataUrl: string }): Promise<File> {
  const response = await fetch(image.dataUrl)
  const blob = await response.blob()
  return new File([blob], image.name, { type: 'image/png' })
}

/**
 * Drains Design Mode hand-offs through the official composer seats: draft,
 * attachments, upload state, and submit. Requests stay session-addressed so a
 * design tab for another Session never writes into the visible draft.
 */
export function DesignChatBridge(props: DesignChatBridgeProps): null {
  const { sessionId, useInput, useFileUploads } = props
  const input = useInput === undefined ? undefined : useInput(state => state)
  const uploads = useFileUploads === undefined ? {} : useFileUploads(state => state)
  const latest = useRef({
    sessionId,
    input,
    uploads,
    inputActions: props.inputActions,
    keyboard: props.keyboard,
    addFiles: props.addFiles,
    resolveDraftAttachments: props.resolveDraftAttachments,
  })
  latest.current = {
    sessionId,
    input,
    uploads,
    inputActions: props.inputActions,
    keyboard: props.keyboard,
    addFiles: props.addFiles,
    resolveDraftAttachments: props.resolveDraftAttachments,
  }
  const busy = useRef(false)
  const alive = useRef(true)

  const uploadsPending = (): boolean => {
    const state = latest.current
    const current = state.input
    if (current === undefined) return true
    const attachments = state.resolveDraftAttachments?.(current.attachmentIds) ?? []
    const map = state.uploads
    return attachments.some(attachment => attachment.kind === 'file'
      ? map[attachment.id]?.status !== 'ready'
      : map[attachment.id] !== undefined && map[attachment.id]?.status !== 'ready')
  }

  const deliver = async (request: ChatRequest): Promise<boolean> => {
    const ready = await waitUntil(() => {
      const state = latest.current
      if (state.input === undefined || state.inputActions === undefined) return false
      return state.input.phase === 'plain'
    }, 4000)
    if (!ready) return false

    if (request.images.length > 0) {
      const state = latest.current
      const addFiles = state.addFiles
      if (addFiles !== undefined) {
        try {
          const files = await Promise.all(request.images.map(image => dataUrlFile(image)))
          const baseIds = new Set(state.input?.attachmentIds ?? [])
          const refused = addFiles(files)
          if (typeof refused === 'string') {
            console.warn('[design-mode] could not attach screenshots:', refused)
          } else {
            await waitUntil(() => {
              const current = latest.current.input
              if (current === undefined) return false
              const added = current.attachmentIds.filter(id => !baseIds.has(id)).length
              return added >= files.length && !uploadsPending()
            }, 15000)
          }
        } catch (error) {
          console.warn('[design-mode] screenshot attachment failed', error)
        }
      }
    }

    await waitUntil(() => !uploadsPending(), 4000)

    const baseDraft = latest.current.input?.draft ?? ''
    const merged = baseDraft.trim() === '' ? request.text : `${baseDraft.replace(/\s+$/u, '')}\n\n${request.text}`
    latest.current.inputActions?.setDraft(merged)

    await waitUntil(() => {
      const current = latest.current.input
      if (current === undefined) return false
      return current.draft === merged || current.draft.trim() === merged.trim()
        || (baseDraft !== '' && current.draft !== baseDraft)
    }, 2500)
    await wait(50)

    if (request.action === 'send') {
      await waitUntil(() => latest.current.input?.phase === 'plain', 2000)
      latest.current.keyboard?.submit('queue', 'enter')
    }
    return true
  }

  const drain = async (): Promise<void> => {
    if (busy.current) return
    busy.current = true
    try {
      for (;;) {
        const state = latest.current
        if (!alive.current || state.sessionId === undefined) return
        const request = designChatMailbox.forSession(state.sessionId)[0]
        if (request === undefined) return
        const delivered = await deliver(request)
        if (!alive.current) return
        if (!delivered) {
          console.warn('[design-mode] the composer is not ready for request', request.id)
          return
        }
        designChatMailbox.remove(state.sessionId, request.id)
      }
    } finally {
      busy.current = false
      const state = latest.current
      if (alive.current && state.sessionId !== undefined && designChatMailbox.forSession(state.sessionId).length > 0) {
        void drain()
      }
    }
  }

  useEffect(() => {
    if (sessionId === undefined) return
    alive.current = true
    const unsubscribe = designChatMailbox.subscribe(() => { void drain() })
    void drain()
    return () => {
      unsubscribe()
      alive.current = false
    }
  }, [sessionId])

  return null
}
