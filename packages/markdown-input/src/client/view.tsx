import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MarkdownEditor, type MarkdownEditorCommands } from './MarkdownEditor.tsx'
import { referencesAfterEdit, type EditableOccurrence } from './draft-sync.ts'
import type { zh } from './locales.ts'
import type { InlineCommandRegistry, TriggerTier } from './inline-commands.ts'
import cssText from './styles.css'

type LocaleKey = keyof typeof zh
type BusyEnter = 'queue' | 'steer'
type ArbitrateKey = 'up' | 'down' | 'enter' | 'escape' | 'tab' | 'tabBack'
type ArbitrateOutcome = 'consumed' | 'pick-highlighted' | 'pass'
export type TrackTrigger = (draft: string, caret: number, tier: TriggerTier, draftRev: number) => void

interface InputSnapshot {
  readonly draft: string
  readonly draftRev: number
  readonly phase: 'plain' | 'adjudicating' | 'claimed' | 'submitting' | 'sending'
  readonly claim?: { readonly name: string; readonly token: string; readonly hint?: string; readonly attachments?: boolean }
  readonly occurrences: readonly EditableOccurrence[]
  readonly attachmentIds: readonly string[]
  readonly queue: readonly unknown[]
}

interface InputActions {
  setDraft(text: string): void
}

interface SessionSnapshot {
  readonly running?: boolean
  readonly removed?: boolean
  readonly subagent?: { readonly address?: { readonly mode?: string } } | null
}

interface ComposerKeyboard {
  submit(mode: BusyEnter, source?: 'click' | 'enter'): void
  steerQueue(): void
  arbitrate(key: ArbitrateKey, composing: boolean): ArbitrateOutcome
  space(): boolean
  dismissPopup(): void
  recallHistory(direction: 'older' | 'newer'): boolean
}

interface AttachmentView {
  readonly id: string
  readonly kind: string
}

interface UploadView {
  readonly status?: string
}

interface ComposerOverlayProps {
  readonly sessionId: string
  readonly useInput: <T>(selector: (state: InputSnapshot | undefined) => T) => T
  readonly inputActions?: InputActions
  readonly useSession: <T>(selector: (state: SessionSnapshot | undefined) => T) => T
  readonly keyboard?: ComposerKeyboard
  readonly useBusyEnter?: <T>(selector: (state: BusyEnter) => T) => T
  readonly useFileUploads?: <T>(selector: (state: Record<string, UploadView | undefined>) => T) => T
  readonly resolveDraftAttachments?: (ids: readonly string[]) => readonly AttachmentView[]
  readonly addFiles?: (files: readonly File[], directories?: ReadonlySet<File>) => string | null
  readonly inlineCommands?: InlineCommandRegistry
  readonly trackTrigger?: TrackTrigger
  readonly t: (key: LocaleKey) => string
}

interface ChromeSnapshot {
  readonly editable: boolean
  readonly placeholder: string
  readonly ariaLabel: string
}

const EMPTY_CHROME: ChromeSnapshot = { editable: false, placeholder: '', ariaLabel: '' }
const EMPTY_UPLOADS: Readonly<Record<string, UploadView | undefined>> = {}

export function MarkdownComposerOverlay({
  sessionId, useInput, inputActions, useSession, keyboard, useBusyEnter, useFileUploads,
  resolveDraftAttachments, addFiles, inlineCommands, trackTrigger, t,
}: ComposerOverlayProps) {
  const input = useInput(state => state)
  const running = useSession(state => state?.running === true)
  const subagent = useSession(state => state?.subagent ?? null)
  const busyEnter = useBusyEnter === undefined ? 'queue' : useBusyEnter(state => state)
  const uploads = useFileUploads === undefined ? EMPTY_UPLOADS : useFileUploads(state => state)
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [chrome, setChrome] = useState<ChromeSnapshot>(EMPTY_CHROME)
  const [flash, setFlash] = useState<string | null>(null)
  const [caretOffset, setCaretOffset] = useState<number | null>(null)
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const draftRef = useRef('')
  draftRef.current = input?.draft ?? ''
  const inputActionsRef = useRef(inputActions)
  inputActionsRef.current = inputActions

  useLayoutEffect(() => {
    const anchor = anchorRef.current
    if (anchor === null) return
    const card = anchor.closest('[data-composer-card]')
    const scroll = card?.querySelector('[data-input-scroll]')
    if (!(scroll instanceof HTMLElement)) return
    const editable = scroll.querySelector('[contenteditable]')
    if (!(editable instanceof HTMLElement)) return

    const readChrome = () => {
      const next: ChromeSnapshot = {
        editable: editable.getAttribute('contenteditable') === 'true',
        placeholder: editable.getAttribute('data-placeholder') ?? '',
        ariaLabel: editable.getAttribute('aria-label') ?? '',
      }
      setChrome(current => current.editable === next.editable && current.placeholder === next.placeholder
        && current.ariaLabel === next.ariaLabel ? current : next)
    }
    readChrome()
    const observer = new MutationObserver(readChrome)
    observer.observe(editable, {
      attributes: true,
      attributeFilter: ['contenteditable', 'data-placeholder', 'aria-label'],
    })

    const hostElement = document.createElement('div')
    hostElement.className = 'fm-embedHost'
    hostElement.setAttribute('data-markdown-input-host', '')
    scroll.after(hostElement)
    const previousDisplay = scroll.style.display
    scroll.style.display = 'none'
    setHost(hostElement)
    return () => {
      observer.disconnect()
      scroll.style.display = previousDisplay
      hostElement.remove()
    }
  }, [sessionId])

  useEffect(() => {
    if (flash === null) return
    const timer = setTimeout(() => { setFlash(null) }, 2400)
    return () => { clearTimeout(timer) }
  }, [flash])

  useEffect(() => {
    if (inlineCommands === undefined) return
    return inlineCommands.attach(sessionId, {
      snapshot: () => ({ draft: draftRef.current }),
      replace: text => { inputActionsRef.current?.setDraft(text) },
    })
  }, [inlineCommands, sessionId])

  useEffect(() => {
    if (trackTrigger === undefined || input === undefined || caretOffset === null) return
    if (caretOffset < 0) {
      trackTrigger(input.draft, input.draft.length, 'frozen', input.draftRev)
      return
    }
    const tier: TriggerTier = input.phase === 'plain' || input.phase === 'claimed' ? input.phase : 'frozen'
    trackTrigger(input.draft, Math.min(caretOffset, input.draft.length), tier, input.draftRev)
  }, [input?.draft, input?.draftRev, input?.phase, caretOffset, trackTrigger])

  const attachments = input === undefined || resolveDraftAttachments === undefined
    ? []
    : resolveDraftAttachments(input.attachmentIds)
  const uploadsPending = attachments.some(attachment => attachment.kind === 'file'
    ? uploads[attachment.id]?.status !== 'ready'
    : uploads[attachment.id] !== undefined && uploads[attachment.id]?.status !== 'ready')
  const machineBusy = input !== undefined
    && (input.phase === 'adjudicating' || input.phase === 'submitting' || input.phase === 'sending')
  const editable = chrome.editable
  const hasContent = input !== undefined && (input.draft.trim() !== '' || attachments.length > 0)
  const canSubmit = editable && !machineBusy && hasContent
  const steeringAvailable = subagent === null || subagent.address?.mode === 'continuable'
  const canSteerQueue = editable && !machineBusy && running && steeringAvailable
    && input !== undefined && input.draft.trim() === '' && input.queue.length > 0

  const submit = (accelerated: boolean): void => {
    if (keyboard === undefined) return
    if (accelerated && canSteerQueue) {
      keyboard.steerQueue()
      return
    }
    if (uploadsPending) {
      setFlash(t('fileUploading'))
      return
    }
    if (!editable || machineBusy || input === undefined) return
    if (input.draft.trim() === '' && attachments.length === 0) return
    const mode: BusyEnter = !running || !steeringAvailable
      ? 'queue'
      : accelerated
        ? busyEnter === 'queue' ? 'steer' : 'queue'
        : busyEnter
    keyboard.submit(mode, 'enter')
  }

  const commands: MarkdownEditorCommands = {
    canSubmit: () => canSubmit,
    submit,
    arbitrate: (key, composing) => keyboard?.arbitrate(key, composing) ?? 'pass',
    space: () => editable && !machineBusy ? keyboard?.space() ?? false : false,
    recallHistory: direction => editable && !machineBusy ? keyboard?.recallHistory(direction) ?? false : false,
    dismissPopup: () => { keyboard?.dismissPopup() },
    intakeFiles: files => {
      if (addFiles === undefined || !editable || machineBusy) return
      const rejected = addFiles(files)
      if (rejected !== null) setFlash(rejected)
    },
  }

  const markdownChanged = (markdown: string): void => {
    if (inputActions === undefined || input === undefined) return
    const references = referencesAfterEdit(input.draft, markdown, input.occurrences)
    const command = input.claim !== undefined && markdown.startsWith(input.claim.token.trimEnd())
      ? { token: input.claim.token }
      : undefined
    if (references.length === 0 && command === undefined) {
      inputActions.setDraft(markdown)
      return
    }
    inputActions.setDraft({ text: markdown, references, ...(command === undefined ? {} : { command }) } as unknown as string)
  }

  if (input === undefined || inputActions === undefined) {
    return <span ref={anchorRef} hidden aria-hidden="true" />
  }

  return (
    <>
      <style>{cssText}</style>
      <span ref={anchorRef} className="fm-embedAnchor" hidden aria-hidden="true" />
      {host === null ? null : createPortal(
        <>
          <MarkdownEditor
            key={sessionId}
            markdown={input.draft}
            editable={editable}
            ariaLabel={chrome.ariaLabel || t('editorLabel')}
            placeholder={chrome.placeholder || t('placeholderDefault')}
            t={t}
            commands={commands}
            onMarkdownChange={markdownChanged}
            onCaretChange={setCaretOffset}
          />
          {flash === null ? null : <div className="fm-embedNotice" role="status">{flash}</div>}
        </>,
        host,
      )}
    </>
  )
}
