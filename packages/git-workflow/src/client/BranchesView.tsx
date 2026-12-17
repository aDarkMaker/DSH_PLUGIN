import { useEffect, useState, type FormEvent } from 'react'
import type { GitBranch, GitSnapshot } from '../types.ts'
import type { GitWorkflowController } from './controller.ts'
import type { GitWorkflowKey } from './locales.ts'

type Translate = (key: GitWorkflowKey) => string

function Divergence({ ahead, behind }: { readonly ahead: number; readonly behind: number }) {
  if (ahead === 0 && behind === 0) return null
  return (
    <span className="gw-divergence">
      {ahead > 0 && <span title={`${ahead} ahead`}>{`↑${ahead}`}</span>}
      {behind > 0 && <span title={`${behind} behind`}>{`↓${behind}`}</span>}
    </span>
  )
}

function BranchRow({ branch, current, t, busy, controller, onMerge }: {
  readonly branch: GitBranch
  readonly current: string | null
  readonly t: Translate
  readonly busy: string | null
  readonly controller: GitWorkflowController
  readonly onMerge: (name: string) => void
}) {
  const disabled = busy !== null
  return (
    <li className={`gw-branchRow${branch.current ? ' gw-branchCurrent' : ''}`}>
      <div className="gw-branchMain">
        <span className={`gw-branchDot${branch.current ? ' gw-branchDotCurrent' : ''}`} aria-hidden="true" />
        <span className="gw-branchText">
          <span className="gw-branchName" title={branch.name}>{branch.name}</span>
          <span className="gw-branchMeta">
            {branch.current && <span className="gw-currentLabel">{t('current')}</span>}
            {branch.upstream !== null && !branch.remote && <span>{branch.upstream}</span>}
            {!branch.remote && <Divergence ahead={branch.ahead} behind={branch.behind} />}
            {branch.subject !== '' && <span className="gw-branchSubject" title={branch.subject}>{branch.subject}</span>}
          </span>
        </span>
      </div>
      {!branch.remote && !branch.current && (
        <div className="gw-branchActions">
          <button
            type="button"
            className="gw-smallButton"
            disabled={disabled}
            onClick={() => { void controller.switchBranch(branch.name) }}
          >
            {t('switchBranch')}
          </button>
          <button
            type="button"
            className="gw-smallButton"
            disabled={disabled}
            onClick={() => onMerge(branch.name)}
          >
            {t('mergeBranch')}
          </button>
        </div>
      )}
    </li>
  )
}

export interface BranchesViewProps {
  readonly snapshot: GitSnapshot
  readonly controller: GitWorkflowController
  readonly busy: string | null
  readonly t: Translate
}

export function BranchesView({ snapshot, controller, busy, t }: BranchesViewProps) {
  const [name, setName] = useState('')
  const [pendingMerge, setPendingMerge] = useState<string | null>(null)
  const local = snapshot.branches.filter(branch => !branch.remote)
  const remote = snapshot.branches.filter(branch => branch.remote)
  const head = snapshot.head
  const disabled = busy !== null

  useEffect(() => {
    setName('')
    setPendingMerge(null)
  }, [snapshot.workspaceId])

  const create = async (): Promise<void> => {
    const value = name.trim()
    if (value === '' || disabled) return
    const result = await controller.createBranch(value)
    if (result.ok) setName('')
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void create()
  }

  const canFetch = snapshot.remotes.length > 0 && head?.detached !== true
  const canPull = head?.upstream !== null && head?.upstream !== undefined && head.detached !== true
  const canPush = head?.upstream !== null && head?.upstream !== undefined && head.detached !== true
  const canPublish = head !== undefined && !head.detached && !head.unborn && snapshot.remotes.length > 0

  return (
    <div className="gw-tabBody gw-branches">
      <div className="gw-syncBar">
        {canFetch && (
          <button type="button" className="gw-smallButton" disabled={disabled} onClick={() => { void controller.fetch() }}>
            {t('fetch')}
          </button>
        )}
        {canPull && (
          <button type="button" className="gw-smallButton" disabled={disabled || (head?.behind ?? 0) === 0} onClick={() => { void controller.pull() }}>
            {t('pull')}
          </button>
        )}
        {canPush ? (
          <button type="button" className="gw-smallButton" disabled={disabled || (head?.ahead ?? 0) === 0} onClick={() => { void controller.push() }}>
            {t('push')}
          </button>
        ) : canPublish ? (
          <button type="button" className="gw-smallButton" disabled={disabled} onClick={() => { void controller.publish() }}>
            {t('publish')}
          </button>
        ) : null}
      </div>

      {pendingMerge !== null && (
        <div className="gw-confirm" role="alertdialog" aria-live="polite">
          <p><strong>{pendingMerge}</strong> · {t('mergeConfirm')}</p>
          <div className="gw-confirmActions">
            <button type="button" className="gw-smallButton" onClick={() => setPendingMerge(null)}>
              {t('cancel')}
            </button>
            <button
              type="button"
              className="gw-smallButton gw-primaryButton"
              onClick={() => {
                const branch = pendingMerge
                setPendingMerge(null)
                void controller.mergeBranch(branch)
              }}
            >
              {t('confirmMerge')}
            </button>
          </div>
        </div>
      )}

      <h3 className="gw-groupTitle">
        <span>{t('localBranches')}</span>
        <span className="gw-groupCount">{local.length}</span>
      </h3>
      {local.length > 0
        ? (
          <ul className="gw-branchList">
            {local.map(branch => (
              <BranchRow
                key={branch.ref}
                branch={branch}
                current={head?.branch ?? null}
                t={t}
                busy={busy}
                controller={controller}
                onMerge={value => { setPendingMerge(value); controller.dismissActionError() }}
              />
            ))}
          </ul>
        )
        : <p className="gw-empty">{t('unborn')}</p>}

      {remote.length > 0 && (
        <>
          <h3 className="gw-groupTitle">
            <span>{t('remoteBranches')}</span>
            <span className="gw-groupCount">{remote.length}</span>
          </h3>
          <ul className="gw-branchList">
            {remote.map(branch => (
              <BranchRow
                key={branch.ref}
                branch={branch}
                current={head?.branch ?? null}
                t={t}
                busy={busy}
                controller={controller}
                onMerge={value => { setPendingMerge(value); controller.dismissActionError() }}
              />
            ))}
          </ul>
        </>
      )}

      <form className="gw-newBranch" onSubmit={onSubmit}>
        <label className="gw-fieldLabel" htmlFor="gw-new-branch-name">{t('newBranch')}</label>
        <div className="gw-inlineForm">
          <input
            id="gw-new-branch-name"
            className="gw-textInput"
            type="text"
            value={name}
            aria-label={t('newBranchName')}
            autoComplete="off"
            spellCheck={false}
            onChange={event => setName(event.target.value)}
          />
          <button type="submit" className="gw-smallButton" disabled={disabled || name.trim() === ''}>
            {t('create')}
          </button>
        </div>
      </form>
    </div>
  )
}
