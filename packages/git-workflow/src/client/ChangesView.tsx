import { useEffect, useState, type FormEvent } from 'react'
import type { GitChangeKind, GitFileChange, GitSnapshot } from '../types.ts'
import type { GitWorkflowController } from './controller.ts'
import type { GitWorkflowKey } from './locales.ts'

type Translate = (key: GitWorkflowKey) => string
type ChangeMode = 'staged' | 'unstaged' | 'untracked'

const STATUS_LABEL: Record<GitChangeKind, GitWorkflowKey> = {
  added: 'statusAdded',
  modified: 'statusModified',
  deleted: 'statusDeleted',
  renamed: 'statusRenamed',
  copied: 'statusCopied',
  'type-change': 'statusTypeChange',
  untracked: 'statusUntracked',
  conflict: 'statusConflict',
  unknown: 'statusModified',
}

const STATUS_LETTER: Record<GitChangeKind, string> = {
  added: 'A',
  modified: 'M',
  deleted: 'D',
  renamed: 'R',
  copied: 'C',
  'type-change': 'T',
  untracked: 'U',
  conflict: '!',
  unknown: '?',
}

function ChangeGroup({ title, items, mode, checked, t, busy, controller, onDiscard }: {
  readonly title: string
  readonly items: readonly GitFileChange[]
  readonly mode: ChangeMode
  readonly checked: boolean
  readonly t: Translate
  readonly busy: string | null
  readonly controller: GitWorkflowController
  readonly onDiscard: (change: GitFileChange) => void
}) {
  if (items.length === 0) return null
  const disabled = busy !== null
  const bulkLabel = checked ? t('unstageAll') : t('stageAll')
  return (
    <section className="gw-changeGroup" aria-label={title}>
      <h3 className="gw-groupTitle">
        <span>{title}</span>
        <span className="gw-groupCount">{items.length}</span>
        <button
          type="button"
          className="gw-groupAll"
          disabled={disabled}
          aria-label={bulkLabel}
          title={bulkLabel}
          onClick={() => {
            const paths = items.map(item => item.path)
            if (checked) void controller.unstage(paths)
            else void controller.stage(paths)
          }}
        >
          ALL
        </button>
      </h3>
      <ul className="gw-fileList">
        {items.map((change) => (
          <li key={`${mode}:${change.path}`} className="gw-fileRow">
            <input
              type="checkbox"
              className="gw-fileCheck"
              checked={checked}
              disabled={disabled}
              aria-label={`${checked ? t('unstageFile') : t('stageFile')} ${change.path}`}
              onChange={() => {
                if (checked) void controller.unstage([change.path])
                else void controller.stage([change.path])
              }}
            />
            <span
              className={`gw-status gw-status-${change.kind}`}
              title={t(STATUS_LABEL[change.kind])}
              aria-label={t(STATUS_LABEL[change.kind])}
            >
              {STATUS_LETTER[change.kind]}
            </span>
            <button
              type="button"
              className="gw-fileName"
              title={`${t('openDiff')} ${change.path}`}
              onClick={() => { void controller.loadDiff({ path: change.path, mode }) }}
            >
              <span className="gw-filePath">{change.path}</span>
              {change.originalPath !== undefined && (
                <span className="gw-fileOrigin">{`${change.originalPath} → ${change.path}`}</span>
              )}
            </button>
            {mode !== 'staged' && (
              <button
                type="button"
                className="gw-rowAction"
                disabled={disabled}
                title={t('discardFile')}
                aria-label={`${t('discardFile')} ${change.path}`}
                onClick={() => onDiscard(change)}
              >
                {t('discard')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

export interface ChangesViewProps {
  readonly snapshot: GitSnapshot
  readonly controller: GitWorkflowController
  readonly busy: string | null
  readonly t: Translate
}

export function ChangesView({ snapshot, controller, busy, t }: ChangesViewProps) {
  const [message, setMessage] = useState('')
  const [pendingDiscard, setPendingDiscard] = useState<{ readonly paths: readonly string[]; readonly deleteOnly: boolean } | null>(null)
  const conflicts = snapshot.changes.filter(change => change.conflicted)
  const staged = snapshot.changes.filter(change => change.staged && !change.conflicted)
  const unstaged = snapshot.changes.filter(change => change.unstaged && !change.conflicted && !change.untracked)
  const untracked = snapshot.changes.filter(change => change.untracked && !change.conflicted)
  const empty = snapshot.changes.length === 0
  const disabled = busy !== null

  useEffect(() => {
    setMessage('')
    setPendingDiscard(null)
  }, [snapshot.workspaceId])

  const submit = async (): Promise<void> => {
    if (disabled || staged.length === 0 || message.trim() === '') return
    const result = await controller.commit(message)
    if (result.ok) setMessage('')
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void submit()
  }

  const askDiscard = (change: GitFileChange): void => {
    setPendingDiscard({ paths: [change.path], deleteOnly: change.untracked })
    controller.dismissActionError()
  }

  const confirmDiscard = async (): Promise<void> => {
    if (pendingDiscard === null) return
    const result = await controller.discard(pendingDiscard.paths)
    if (result.ok) setPendingDiscard(null)
  }

  return (
    <div className="gw-tabBody gw-changes">
      {empty && <p className="gw-empty">{t('changesEmpty')}</p>}
      {conflicts.length > 0 && (
        <ChangeGroup
          title={t('conflicts')}
          items={conflicts}
          mode="unstaged"
          checked={false}
          t={t}
          busy={busy}
          controller={controller}
          onDiscard={askDiscard}
        />
      )}
      <ChangeGroup
        title={t('staged')}
        items={staged}
        mode="staged"
        checked
        t={t}
        busy={busy}
        controller={controller}
        onDiscard={askDiscard}
      />
      <ChangeGroup
        title={t('unstaged')}
        items={unstaged}
        mode="unstaged"
        checked={false}
        t={t}
        busy={busy}
        controller={controller}
        onDiscard={askDiscard}
      />
      <ChangeGroup
        title={t('untracked')}
        items={untracked}
        mode="untracked"
        checked={false}
        t={t}
        busy={busy}
        controller={controller}
        onDiscard={askDiscard}
      />

      {pendingDiscard !== null && (
        <div className="gw-confirm" role="alertdialog" aria-live="polite">
          <p>{t(pendingDiscard.deleteOnly ? 'deleteUntrackedConfirm' : 'discardConfirm')}</p>
          <div className="gw-confirmActions">
            <button type="button" className="gw-smallButton" onClick={() => setPendingDiscard(null)}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className="gw-smallButton gw-dangerButton"
              onClick={() => { void confirmDiscard() }}
            >
              {t(pendingDiscard.deleteOnly ? 'confirmDelete' : 'confirmDiscard')}
            </button>
          </div>
        </div>
      )}

      {!empty && (
        <form className="gw-commitForm" onSubmit={onSubmit}>
          <textarea
            className="gw-commitInput"
            aria-label={t('commitMessage')}
            rows={2}
            value={message}
            onChange={event => setMessage(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                void submit()
              }
            }}
          />
          <button
            type="submit"
            className="gw-primaryButton"
            disabled={disabled || staged.length === 0 || message.trim() === ''}
            title={staged.length === 0 ? t('noChangesToCommit') : message.trim() === '' ? t('emptyCommitMessage') : undefined}
          >
            {busy === 'commit' ? t('committing') : t('commit')}
          </button>
        </form>
      )}
    </div>
  )
}
