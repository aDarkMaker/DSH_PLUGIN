import type { ChatAction, ChatImage, ChatRequest } from './protocol.ts'

let sequence = 0

export function nextId(prefix: string): string {
  sequence += 1
  return `${prefix}-${Date.now().toString(36)}-${sequence}`
}

const EMPTY: readonly ChatRequest[] = []

/**
 * Session-addressed hand-off between a Design Mode tab and the official
 * composer. The designer tab writes requests; the composer bridge drains
 * them through the official draft, attachment and submit seats.
 */
export class DesignChatMailbox {
  private readonly sessions = new Map<string, readonly ChatRequest[]>()
  private readonly listeners = new Set<() => void>()

  forSession(sessionId: string): readonly ChatRequest[] {
    return this.sessions.get(sessionId) ?? EMPTY
  }

  enqueue(sessionId: string, input: {
    readonly text: string
    readonly images: readonly ChatImage[]
    readonly action: ChatAction
  }): ChatRequest {
    const request: ChatRequest = {
      id: nextId('design-chat'),
      sessionId,
      text: input.text,
      images: input.images,
      action: input.action,
    }
    const current = this.forSession(sessionId)
    this.sessions.set(sessionId, [...current, request])
    this.notify()
    return request
  }

  remove(sessionId: string, id: string): void {
    const current = this.forSession(sessionId)
    const next = current.filter(request => request.id !== id)
    if (next.length === current.length) return
    if (next.length === 0) this.sessions.delete(sessionId)
    else this.sessions.set(sessionId, next)
    this.notify()
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }
}

export const designChatMailbox = new DesignChatMailbox()
