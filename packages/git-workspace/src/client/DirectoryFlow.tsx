import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, ComponentType, CSSProperties, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { normalizeRepositoryUrl, validateDirectoryName } from '../repository-url.ts'
import type { CloneErrorCode, CloneFromUrlRequest, CloneFromUrlResult, CloneProgress } from '../types.ts'
import cssText from './styles.css'

export interface GitWorkspaceApi {
  cloneFromUrl(
    request: CloneFromUrlRequest,
    signal: AbortSignal,
    onProgress?: (progress: CloneProgress) => void,
  ): Promise<CloneFromUrlResult>
  getHomeDirectory(): string | undefined
}

interface DirectoryFlowOwnerProps {
  readonly open: boolean
  readonly busy: boolean
  readonly onPicked: (path: string) => void
  readonly onCancel: () => void
  readonly onError: (message: string) => void
}

export interface DirectoryFlowProps extends DirectoryFlowOwnerProps, GitWorkspaceApi {
  readonly t: (key: string) => string
  readonly useDocumentPortal: () => ComponentType<{ children?: ReactNode }>
  readonly renderFactorySlot: (
    name: string,
    owner: DirectoryFlowOwnerProps,
    options: { fallback: null },
  ) => ReactNode
}

type Stage = 'choose' | 'git' | 'local' | 'parent'
type Phase = 'idle' | 'cloning' | 'opening'

interface UiError {
  readonly code: CloneErrorCode | 'remote' | 'picker-failed'
  readonly message: string
}

interface AnchorRect {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

function readableMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return ''
  }
}

function captureAnchor(label: string): AnchorRect | null {
  const active = document.activeElement
  const activeIsButton = active instanceof HTMLButtonElement
    || active?.getAttribute('role') === 'button'
    || active?.getAttribute('role') === 'menuitem'
  if (active instanceof HTMLElement && activeIsButton && active.getClientRects().length > 0) {
    const rect = active.getBoundingClientRect()
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
  }
  for (const button of document.querySelectorAll<HTMLElement>('button')) {
    if (button.getClientRects().length === 0) continue
    const accessible = button.getAttribute('aria-label') ?? ''
    const text = button.textContent?.trim() ?? ''
    if (accessible === label || text === label || accessible.toLowerCase().includes('add workspace') || accessible.includes('添加工作区')) {
      const rect = button.getBoundingClientRect()
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom }
    }
  }
  return null
}

export function GitWorkspaceDirectoryFlow(props: DirectoryFlowProps): ReactNode {
  const { open, busy, onPicked, onCancel, onError, renderFactorySlot, useDocumentPortal, cloneFromUrl, getHomeDirectory, t } = props
  const Portal = useDocumentPortal()
  const popoverRef = useRef<HTMLElement>(null)
  const firstChoiceRef = useRef<HTMLButtonElement>(null)
  const urlInputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const localMissingReported = useRef(false)
  const [stage, setStage] = useState<Stage>('choose')
  const [phase, setPhase] = useState<Phase>('idle')
  const [url, setUrl] = useState('')
  const [urlTouched, setUrlTouched] = useState(false)
  const [directoryName, setDirectoryName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)
  const [parentDirectory, setParentDirectory] = useState('')
  const [error, setError] = useState<UiError | null>(null)
  const [anchor, setAnchor] = useState<AnchorRect | null>(null)
  const [cloneProgress, setCloneProgress] = useState<CloneProgress | null>(null)

  const normalized = useMemo(() => (url.trim() === '' ? undefined : normalizeRepositoryUrl(url)), [url])
  const suggestedName = normalized?.ok === true ? normalized.suggestedName : ''
  const nameIssue = validateDirectoryName(directoryName)
  const urlIssue = normalized?.ok === true ? undefined : t('invalidUrl')
  const canImport = normalized?.ok === true
    && nameIssue === undefined
    && parentDirectory !== ''
    && phase === 'idle'
    && !busy

  useEffect(() => {
    if (open) {
      localMissingReported.current = false
      setStage('choose')
      setPhase('idle')
      setError(null)
      setCloneProgress(null)
      setUrlTouched(false)
      setNameTouched(false)
      setUrl('')
      setDirectoryName('')
      setParentDirectory(getHomeDirectory() ?? '')
      setAnchor(captureAnchor(t('addWorkspace')))
    } else {
      controllerRef.current?.abort()
      controllerRef.current = null
      setStage('choose')
      setPhase('idle')
      setError(null)
      setCloneProgress(null)
      setAnchor(null)
    }
  }, [open])

  useEffect(() => {
    if (!nameTouched) setDirectoryName(suggestedName)
  }, [suggestedName, nameTouched])

  useEffect(() => {
    if (phase !== 'opening') return
    const timer = setTimeout(() => { setPhase('idle') }, 1000)
    return () => { clearTimeout(timer) }
  }, [phase])

  useEffect(() => {
    if (!open) return
    let frame: number | undefined
    if (phase !== 'idle') {
      frame = requestAnimationFrame(() => { cancelRef.current?.focus() })
    } else if (stage === 'choose') {
      frame = requestAnimationFrame(() => { firstChoiceRef.current?.focus() })
    } else if (stage === 'git') {
      frame = requestAnimationFrame(() => { urlInputRef.current?.focus() })
    }
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [open, stage, phase])

  useEffect(() => () => {
    controllerRef.current?.abort()
  }, [])

  const handleClose = (): void => {
    if (busy) return
    controllerRef.current?.abort()
    controllerRef.current = null
    onCancel()
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    handleClose()
  }

  const handleBackdrop = (event: ReactMouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget && phase === 'idle' && !busy) handleClose()
  }

  const beginImport = async (): Promise<void> => {
    if (phase !== 'idle' || busy) return
    setUrlTouched(true)
    setNameTouched(true)
    if (normalized?.ok !== true || nameIssue !== undefined || parentDirectory === '') return
    setError(null)
    setCloneProgress(null)
    setPhase('cloning')
    const controller = new AbortController()
    controllerRef.current = controller
    try {
      const result = await cloneFromUrl({
        url: normalized.url,
        parentDirectory,
        directoryName: directoryName.trim(),
      }, controller.signal, progress => {
        if (!controller.signal.aborted) setCloneProgress(progress)
      })
      if (controller.signal.aborted) return
      if (!result.ok) {
        setError({ code: result.error?.code ?? 'clone-failed', message: result.error?.message ?? '' })
        setCloneProgress(null)
        setPhase('idle')
        return
      }
      if (result.path === undefined || result.path === '') {
        setError({ code: 'clone-failed', message: 'The host returned no clone path.' })
        setCloneProgress(null)
        setPhase('idle')
        return
      }
      setPhase('opening')
      onPicked(result.path)
    } catch (reason: unknown) {
      if (controller.signal.aborted) return
      setError({ code: 'remote', message: readableMessage(reason) })
      setCloneProgress(null)
      setPhase('idle')
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
    }
  }

  const errorText = (code: UiError['code']): string => {
    switch (code) {
      case 'invalid-url': return t('invalidUrl')
      case 'invalid-name': return t('invalidFolderName')
      case 'invalid-parent': return t('errorInvalidParent')
      case 'destination-exists': return t('errorDestinationExists')
      case 'git-unavailable': return t('errorGitUnavailable')
      case 'authentication-failed': return t('errorAuthentication')
      case 'repository-not-found': return t('errorRepositoryNotFound')
      case 'network-failed': return t('errorNetwork')
      case 'cancelled': return t('errorCancelled')
      case 'remote': return t('errorRemote')
      case 'picker-failed': return t('pickerUnavailable')
      default: return t('errorCloneFailed')
    }
  }

  if (!open) return null

  const ownerProps: DirectoryFlowOwnerProps = { open, busy, onPicked, onCancel, onError }
  const localPicker = stage === 'local'
    ? renderFactorySlot('directory.browser', ownerProps, { fallback: null })
    : null
  if (stage === 'local') {
    if (localPicker == null) {
      if (!localMissingReported.current) {
        localMissingReported.current = true
        queueMicrotask(() => { onError(t('pickerUnavailable')) })
      }
      return null
    }
    return localPicker
  }

  if (stage === 'parent') {
    const parentPicker = renderFactorySlot('directory.browser', {
      open: true,
      busy: false,
      onPicked: (path) => {
        setParentDirectory(path)
        setError(null)
        setStage('git')
      },
      onCancel: () => { setStage('git') },
      onError: (message) => {
        setError({ code: 'picker-failed', message })
        setStage('git')
      },
    }, { fallback: null })
    if (parentPicker != null) return parentPicker
    queueMicrotask(() => {
      setError({ code: 'picker-failed', message: t('pickerUnavailable') })
      setStage('git')
    })
    return null
  }

  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const width = stage === 'choose' ? 184 : 320
  let left = anchor?.left ?? 16
  if (left + width > viewportWidth - 8) left = Math.max(8, viewportWidth - width - 8)
  let top = anchor === null ? 64 : anchor!.bottom + 6
  if (anchor !== null && anchor.top > viewportHeight * 0.55) {
    top = Math.max(8, anchor.top - (stage === 'choose' ? 104 : 246))
  }
  const frameStyle: CSSProperties = { left, top, width }

  const frame = (content: ReactNode, className: string, label: string): ReactNode => (
    <>
      <style>{cssText}</style>
      <Portal>
        <div className="gwi-layer" onMouseDown={handleBackdrop}>
          <section
            ref={popoverRef}
            className={`gwi-popover ${className}`}
            style={frameStyle}
            role="dialog"
            aria-label={label}
            tabIndex={-1}
            onKeyDown={handleKeyDown}
          >
            {content}
          </section>
        </div>
      </Portal>
    </>
  )

  if (phase !== 'idle') {
    const progressPercent = phase === 'opening' ? 100 : cloneProgress?.percent ?? null
    return frame(
      <div className="gwi-cloning" role="status" aria-live="polite">
        <div className="gwi-cloningRow">
          <span className="gwi-spinner" aria-hidden="true" />
          <span className="gwi-cloningText">{phase === 'opening' ? t('opening') : t('cloning')}</span>
          <button ref={cancelRef} type="button" className="gwi-linkButton" disabled={busy} onClick={handleClose}>
            {t('cancel')}
          </button>
        </div>
        <div className="gwi-progressRow">
          <div
            className="gwi-progressTrack"
            role="progressbar"
            aria-label={t('cloneProgress')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent ?? undefined}
          >
            <div
              className="gwi-progressFill"
              data-indeterminate={progressPercent === null ? '' : undefined}
              style={progressPercent === null ? undefined : { width: `${progressPercent}%` }}
            />
          </div>
          {progressPercent === null ? null : <span className="gwi-progressValue">{progressPercent}%</span>}
        </div>
      </div>,
      'gwi-cloningBox',
      t('cloneTitle'),
    )
  }

  if (stage === 'choose') {
    return frame(
      <>
        <button
          ref={firstChoiceRef}
          type="button"
          className="gwi-menuItem"
          disabled={busy}
          onClick={() => { setError(null); setStage('local') }}
        >
          {t('localFolder')}
        </button>
        <button
          type="button"
          className="gwi-menuItem"
          disabled={busy}
          onClick={() => {
            setError(null)
            setUrlTouched(false)
            setNameTouched(false)
            setStage('git')
          }}
        >
          {t('gitRepository')}
        </button>
      </>,
      'gwi-menu',
      t('addWorkspace'),
    )
  }

  const showUrlIssue = urlTouched && urlIssue !== undefined
  const showNameIssue = (nameTouched || directoryName.length > 0) && nameIssue !== undefined
  const errorBanner = error === null ? null : <p className="gwi-error" role="alert">{errorText(error.code)}</p>

  return frame(
    <>
      {errorBanner}
      <input
        ref={urlInputRef}
        className="gwi-input"
        type="text"
        value={url}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={t('repositoryPlaceholder')}
        aria-label={t('repositoryLabel')}
        aria-invalid={showUrlIssue}
        onChange={(event: ChangeEvent<HTMLInputElement>) => { setUrl(event.target.value); setError(null) }}
        onBlur={() => { if (url.trim() !== '') setUrlTouched(true) }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && canImport) {
            event.preventDefault()
            void beginImport()
          }
        }}
      />
      {showUrlIssue && <p className="gwi-error">{urlIssue}</p>}
      <input
        className="gwi-input"
        type="text"
        value={directoryName}
        placeholder={t('folderNameLabel')}
        aria-label={t('folderNameLabel')}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-invalid={showNameIssue}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          setNameTouched(true)
          setDirectoryName(event.target.value)
          setError(null)
        }}
      />
      {showNameIssue && <p className="gwi-error">{t('invalidFolderName')}</p>}
      <button
        type="button"
        className="gwi-location"
        aria-label={`${t('locationLabel')}: ${parentDirectory || t('chooseLocation')}`}
        onClick={() => { setError(null); setStage('parent') }}
      >
        <span className="gwi-locationText">{parentDirectory || t('chooseLocation')}</span>
      </button>
      <div className="gwi-actions">
        <button
          type="button"
          className="gwi-linkButton"
          onMouseDown={(event) => { event.preventDefault() }}
          onClick={() => {
            setError(null)
            setUrlTouched(false)
            setNameTouched(false)
            setStage('choose')
          }}
        >
          {t('back')}
        </button>
        <button type="button" className="gwi-primarySmall" disabled={!canImport} onClick={() => { void beginImport() }}>
          {t('importAction')}
        </button>
      </div>
    </>,
    'gwi-formPopover',
    t('cloneTitle'),
  )
}
