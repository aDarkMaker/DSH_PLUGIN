import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactElement } from 'react'
import type { IdeEnvironment, IdeTypecheckResult } from '../types.ts'
import type { CodeIdeRemote } from './api.ts'

export function EnvironmentStatusBar({ api, sessionId, root, t, checkSignal, environmentSignal, onOpenDiagnostic, onCheckResult, onDialogOpenChange }: {
  readonly api: CodeIdeRemote
  readonly sessionId: string
  readonly root: string
  readonly t: (key: string) => string
  readonly checkSignal: number
  readonly environmentSignal: number
  readonly onOpenDiagnostic: (path: string, line: number, column: number) => void
  readonly onCheckResult?: (result: IdeTypecheckResult) => void
  readonly onDialogOpenChange?: (open: boolean) => void
}): ReactElement {
  const [environment, setEnvironment] = useState<IdeEnvironment | null>(null)
  const [check, setCheck] = useState<IdeTypecheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const checkController = useRef<AbortController | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const publishCheck = useCallback((result: IdeTypecheckResult): void => {
    setCheck(result)
    onCheckResult?.(result)
  }, [onCheckResult])

  const runCheck = useCallback((): void => {
    checkController.current?.abort()
    const next = new AbortController()
    checkController.current = next
    setChecking(true)
    void (async () => {
      try {
        const result = await api.typecheck(sessionId, next.signal)
        if (next.signal.aborted) return
        const transportStale = !result.ok && /HTTP 404|transport failure/i.test(result.error.message)
        if (result.ok) publishCheck(result.value)
        else publishCheck({
          state: 'unavailable', errors: 0, warnings: 0, diagnostics: [], durationMs: 0,
          message: transportStale ? t('ideRestartNeeded') : t('typecheckFailed'),
        })
      } catch {
        if (!next.signal.aborted) {
          publishCheck({ state: 'unavailable', errors: 0, warnings: 0, diagnostics: [], durationMs: 0, message: t('typecheckFailed') })
        }
      } finally {
        if (!next.signal.aborted) setChecking(false)
      }
    })()
  }, [api, publishCheck, sessionId, t])

  useEffect(() => {
    const next = new AbortController()
    controller.current = next
    setEnvironment(null)
    setCheck(null)
    setDialogOpen(false)
    void (async () => {
      try {
        const result = await api.environment(sessionId, next.signal)
        if (next.signal.aborted) return
        setEnvironment(result.ok ? result.value : { frameworks: [], runtimes: [] })
        runCheck()
      } catch {
        if (!next.signal.aborted) setEnvironment({ frameworks: [], runtimes: [] })
      }
    })()
    return () => {
      next.abort()
      checkController.current?.abort()
    }
  }, [api, environmentSignal, root, runCheck, sessionId])

  useEffect(() => {
    if (checkSignal === 0) return
    runCheck()
  }, [checkSignal, runCheck])

  useEffect(() => {
    onDialogOpenChange?.(dialogOpen)
  }, [dialogOpen, onDialogOpenChange])

  useEffect(() => {
    if (dialogOpen) dialogRef.current?.focus()
  }, [dialogOpen])

  const typecheckLabel = checking
    ? 'TypeScript …'
    : check === null
      ? 'TypeScript —'
      : check.state === 'errors'
        ? `TypeScript ${check.errors}`
        : check.state === 'ok'
          ? 'TypeScript ✓'
          : check.state === 'timed-out'
            ? 'TypeScript !'
            : 'TypeScript —'
  const frameworks = environment?.frameworks ?? []
  const runtimes = environment?.runtimes ?? []
  const summary = check === null
    ? checking ? t('typecheckChecking') : t('typecheckNotRun')
    : check.state === 'errors'
      ? `${check.errors} TypeScript error${check.errors === 1 ? '' : 's'}`
      : check.state === 'ok' ? t('typecheckPassed') : check.message ?? t('typecheckUnavailable')

  const closeDialog = (restoreFocus = true): void => {
    setDialogOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  const onDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeDialog()
      return
    }
    if (event.key !== 'Tab') return
    const dialog = dialogRef.current
    if (dialog === null) return
    const items = [...dialog.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
    )].filter(item => item.getAttribute('aria-hidden') !== 'true')
    if (items.length === 0) {
      event.preventDefault()
      dialog.focus()
      return
    }
    const first = items[0]!
    const last = items[items.length - 1]!
    const active = document.activeElement
    if (event.shiftKey ? active === first || !dialog.contains(active) : active === last || !dialog.contains(active)) {
      event.preventDefault()
      const target = event.shiftKey ? last : first
      target.focus()
    }
  }

  return (
    <footer className="gps-ide-environmentBar" aria-busy={checking || environment === null}>
      <div className="gps-ide-environmentLeft">
        {environment?.gitBranch !== undefined && (
          <span className="gps-ide-environmentItem" title={environment.gitBranch}>
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="4.5" cy="3.5" r="1.7" stroke="currentColor" strokeWidth="1.3" />
              <circle cx="4.5" cy="12.5" r="1.7" stroke="currentColor" strokeWidth="1.3" />
              <circle cx="11.5" cy="6" r="1.7" stroke="currentColor" strokeWidth="1.3" />
              <path d="M4.5 5.2v5.6M11.5 7.7c0 2.2-7 1.5-7 3.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
            <span>{environment.gitBranch}</span>
          </span>
        )}
        <button
          ref={triggerRef}
          type="button"
          className={`gps-ide-environmentItem gps-ide-environmentButton${check?.state === 'errors' ? ' is-error' : ''}${check?.state === 'ok' ? ' is-ok' : ''}`}
          title={check?.message ?? t('typecheckHint')}
          aria-haspopup="dialog"
          aria-expanded={dialogOpen}
          onClick={() => {
            if (dialogOpen) {
              closeDialog()
              return
            }
            setDialogOpen(true)
            runCheck()
          }}
        >{typecheckLabel}</button>
      </div>
      <div className="gps-ide-environmentRight">
        {frameworks.slice(0, 3).map(framework => (
          <span key={framework.id} className="gps-ide-environmentItem" title={`${framework.label}${framework.version === undefined ? '' : ` ${framework.version}`}`}>
            {framework.label}{framework.version === undefined ? '' : ` ${framework.version}`}
          </span>
        ))}
        {environment?.packageManager !== undefined && (
          <span className="gps-ide-environmentItem" title={environment.packageManager.version}>
            {environment.packageManager.name}{environment.packageManager.version === undefined ? '' : ` ${environment.packageManager.version}`}
          </span>
        )}
        {runtimes.slice(0, 3).map(runtime => (
          <span key={runtime.id} className="gps-ide-environmentItem" title={`${runtime.label} ${runtime.version ?? ''}`}>
            {runtime.label}{runtime.version === undefined ? '' : ` ${runtime.version}`}
          </span>
        ))}
        {environment?.typescript !== undefined && (
          <span className="gps-ide-environmentItem" title={`TypeScript ${environment.typescript.version} · ${environment.typescript.source}`}>
            TS {environment.typescript.version}
          </span>
        )}
      </div>
      {dialogOpen && (
        <div
          className="gps-ide-typecheckBackdrop"
          onMouseDown={event => { if (event.target === event.currentTarget) closeDialog() }}
        >
          <div
            ref={dialogRef}
            className="gps-ide-typecheckDialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gps-ide-typecheck-title"
            aria-busy={checking}
            tabIndex={-1}
            onKeyDown={onDialogKeyDown}
          >
            <div className="gps-ide-typecheckHeader">
              <div>
                <div id="gps-ide-typecheck-title" className="gps-ide-typecheckTitle">TypeScript</div>
                <div className="gps-ide-typecheckSummary">{summary}</div>
              </div>
              <button
                type="button"
                className="gps-ide-typecheckClose"
                aria-label={t('closeDialog')}
                title={t('closeDialog')}
                onClick={() => closeDialog()}
              >×</button>
            </div>
            {check === null ? (
              <div className="gps-ide-typecheckEmpty" role="status">
                {checking ? t('typecheckChecking') : t('typecheckNotRun')}
              </div>
            ) : check.diagnostics.length > 0 ? (
              <div className="gps-ide-typecheckDiagnostics">
                {check.diagnostics.slice(0, 60).map((diagnostic, index) => (
                  <button
                    key={`${diagnostic.path}:${diagnostic.line}:${diagnostic.column}:${diagnostic.code}:${index}`}
                    type="button"
                    className="gps-ide-typecheckDiagnostic"
                    onClick={() => {
                      closeDialog(false)
                      onOpenDiagnostic(diagnostic.path, diagnostic.line, diagnostic.column)
                    }}
                  >
                    <span className="gps-ide-typecheckLocation">{diagnostic.path}:{diagnostic.line}:{diagnostic.column}</span>
                    <span className="gps-ide-typecheckMessage">{diagnostic.code} · {diagnostic.message}</span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="gps-ide-typecheckEmpty" role="status">
                {check.state === 'ok' ? t('typecheckPassed') : check.message ?? t('typecheckUnavailable')}
              </div>
            )}
            <div className="gps-ide-typecheckFooter">
              <button type="button" className="gps-ide-button" onClick={() => closeDialog()}>{t('closeDialog')}</button>
            </div>
          </div>
        </div>
      )}
    </footer>
  )
}
