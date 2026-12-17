import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  isSkillName,
  type CreateSkillRequest,
  type ReadValue,
  type RuleItem,
  type RuleRole,
  type SkillItem,
  type SkillScope,
  type SkillsRulesView,
} from '../types.ts'
import { errorMessage, type SkillsRulesApi } from './api.ts'
import { MarkdownBody } from './MarkdownBody.tsx'
import { bodyOfContent, draftFromSkill, sameSkillDraft, type SkillDraft } from './skill-draft.ts'
import cssText from './styles.css'

type Translate = (key: string) => string
type Tab = 'skills' | 'rules' | 'sources'

export interface WorkspaceEntry {
  readonly workspaceId: string
  readonly title: string
  readonly path: string
}

export interface WorkspaceListSource {
  getSnapshot(): { readonly items: readonly WorkspaceEntry[] }
  subscribe(listener: () => void): () => void
}

export interface SkillsRulesPageProps {
  readonly api: SkillsRulesApi
  readonly workspaces: WorkspaceListSource
  readonly openPlugins: () => void
  readonly t: Translate
}

const STORAGE_SCOPE = 'dsh.skillsRules.scope'
const STORAGE_WORKSPACE = 'dsh.skillsRules.workspaceId'
const TABS: readonly Tab[] = ['skills', 'rules', 'sources']

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Browser storage may be disabled; the in-memory state still works.
  }
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match)
}

function splitPath(value: string): string[] {
  return value.split(/[\\/]+/).filter(part => part !== '')
}

function baseName(value: string): string {
  return splitPath(value).at(-1) ?? value
}

function shortDir(value: string): string {
  return splitPath(value).slice(-2).join('/') || value
}

function joinPath(base: string, ...parts: string[]): string {
  const separator = base.includes('\\') && !base.includes('/') ? '\\' : '/'
  return [base.replace(/[\\/]+$/, ''), ...parts].join(separator)
}

function filenameOfRule(value: string): string {
  return baseName(value)
}

function sourceLabel(t: Translate, key: string): string {
  const label = t(`skills.source.${key}`)
  return label === `skills.source.${key}` ? key : label
}

function roleLabel(t: Translate, role: RuleRole): string {
  return t(`rules.role.${role}`)
}

function locationOf(request: { readonly scope: SkillScope; readonly workspaceId: string }): {
  readonly scope: SkillScope
  readonly workspaceId?: string
} {
  return request.scope === 'project'
    ? { scope: 'project', workspaceId: request.workspaceId }
    : { scope: 'global' }
}

function Badge({ children, tone }: { readonly children: ReactNode; readonly tone?: 'warn' | 'strong' }): ReactNode {
  return <span className={tone === undefined ? 'sr-badge' : `sr-badge sr-badge-${tone}`}>{children}</span>
}

function SkillBadges({ item, t }: { readonly item: SkillItem; readonly t: Translate }): ReactNode {
  return (
    <>
      <Badge>{sourceLabel(t, item.sourceKey)}</Badge>
      {!item.editable ? <Badge>{t('common.readOnly')}</Badge> : null}
      {!item.valid ? <Badge tone="warn">{t('common.invalid')}</Badge> : null}
      {item.shadowedBy !== null ? <Badge tone="warn">{t('common.shadowed')}</Badge> : null}
    </>
  )
}

function RuleBadges({ item, t }: { readonly item: RuleItem; readonly t: Translate }): ReactNode {
  return <Badge>{roleLabel(t, item.role)}</Badge>
}

function WorkspaceMenu({ items, value, onChange, t }: {
  readonly items: readonly WorkspaceEntry[]
  readonly value: string
  readonly onChange: (workspaceId: string) => void
  readonly t: Translate
}): ReactNode {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const current = items.find(item => item.workspaceId === value)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      if (rootRef.current?.contains(event.target as Node) !== true) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const choose = (next: string): void => {
    setOpen(false)
    if (next !== value) onChange(next)
  }

  return (
    <div className="sr-workspaceMenu" ref={rootRef}>
      <button
        type="button"
        className="sr-workspaceBtn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('scope.workspace')}
        disabled={items.length === 0}
        onClick={() => setOpen(open ? false : true)}
      >
        <span className="sr-workspaceButtonText">{current?.title ?? t('scope.noWorkspace')}</span>
        {current !== undefined ? <span className="sr-workspaceButtonPath">{shortDir(current.path)}</span> : null}
        <svg className="sr-chevron" width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <div className="sr-workspacePop" role="listbox" aria-label={t('scope.workspace')}>
          {items.map(item => (
            <button
              key={item.workspaceId}
              type="button"
              role="option"
              aria-selected={item.workspaceId === value}
              className="sr-workspaceOption"
              onClick={() => choose(item.workspaceId)}
            >
              <span className="sr-workspaceOptionText">
                <span className="sr-workspaceOptionTitle">{item.title}</span>
                <span className="sr-workspaceOptionPath">{item.path}</span>
              </span>
              {item.workspaceId === value ? <span className="sr-workspaceCheck" aria-hidden="true">✓</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function RuleCreateMenu({ rules, onPick, t }: {
  readonly rules: readonly RuleItem[]
  readonly onPick: (id: string) => void
  readonly t: Translate
}): ReactNode {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const missing = rules.filter(rule => !rule.exists)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      if (rootRef.current?.contains(event.target as Node) !== true) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  if (missing.length === 0) return null
  return (
    <div className="sr-workspaceMenu" ref={rootRef}>
      <button
        type="button"
        className="sr-btn sr-btnPrimary sr-btnSm"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(open ? false : true)}
      >
        {t('actions.newRule')}
      </button>
      {open ? (
        <div className="sr-workspacePop" role="listbox" aria-label={t('actions.newRule')}>
          {missing.map(rule => (
            <button
              key={rule.id}
              type="button"
              role="option"
              aria-selected={false}
              className="sr-workspaceOption"
              onClick={() => { setOpen(false); onPick(rule.id) }}
            >
              <span className="sr-workspaceOptionText">
                <span className="sr-workspaceOptionTitle">{filenameOfRule(rule.path)}</span>
                <span className="sr-workspaceOptionPath">{rule.path}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function SkillsRulesPage({ api, workspaces, openPlugins, t }: SkillsRulesPageProps): ReactNode {
  const snapshot = useSyncExternalStore(
    useCallback((listener: () => void) => workspaces.subscribe(listener), [workspaces]),
    useCallback(() => workspaces.getSnapshot(), [workspaces]),
  )
  const workspaceItems = snapshot.items

  const [scope, setScopeState] = useState<SkillScope>(() => (readStorage(STORAGE_SCOPE) === 'project' ? 'project' : 'global'))
  const [storedWorkspaceId, setStoredWorkspaceId] = useState<string>(() => readStorage(STORAGE_WORKSPACE) ?? '')
  const workspaceId = workspaceItems.some(item => item.workspaceId === storedWorkspaceId)
    ? storedWorkspaceId
    : workspaceItems[0]?.workspaceId ?? ''
  const [tab, setTabState] = useState<Tab>('skills')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<SkillsRulesView | null>(null)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [content, setContent] = useState<ReadValue | null>(null)
  const [contentError, setContentError] = useState<string | null>(null)
  const [contentNonce, setContentNonce] = useState(0)
  const [editorEpoch, setEditorEpoch] = useState(0)
  const [contentLoading, setContentLoading] = useState(false)
  const viewSeq = useRef(0)
  const contentSeq = useRef(0)
  const dirtyRef = useRef(false)

  const markDirty = useCallback((next: boolean): void => {
    dirtyRef.current = next
  }, [])

  const canLeave = useCallback((): boolean => {
    return !dirtyRef.current || window.confirm(t('common.discard'))
  }, [t])

  useEffect(() => {
    if (workspaceId !== '' && workspaceId !== storedWorkspaceId) {
      setStoredWorkspaceId(workspaceId)
      writeStorage(STORAGE_WORKSPACE, workspaceId)
    }
  }, [workspaceId, storedWorkspaceId])

  const activeView = view !== null
    && view.scope === scope
    && (scope === 'global' || view.workspace?.workspaceId === workspaceId)
    ? view
    : null

  const loadView = useCallback(async (): Promise<SkillsRulesView | null> => {
    const sequence = ++viewSeq.current
    if (scope === 'project' && workspaceId === '') {
      setView(null)
      setStatus('idle')
      setLoadError(null)
      return null
    }
    setStatus('loading')
    setLoadError(null)
    try {
      const next = await api.list(locationOf({ scope, workspaceId }))
      if (sequence !== viewSeq.current) return null
      setView(next)
      setStatus('ready')
      return next
    } catch (error) {
      if (sequence !== viewSeq.current) return null
      setLoadError(errorMessage(error))
      setStatus('error')
      return null
    }
  }, [api, scope, workspaceId])

  useEffect(() => {
    setView(null)
    setStatus('idle')
    setLoadError(null)
    setSelectedId(null)
    setContent(null)
    setContentError(null)
    setQuery('')
    setContentLoading(false)
    void loadView()
  }, [loadView])

  const fetchContent = useCallback((id: string): Promise<ReadValue> => {
    return api.read({ ...locationOf({ scope, workspaceId }), id })
  }, [api, scope, workspaceId])

  useEffect(() => {
    const sequence = ++contentSeq.current
    const id = selectedId
    if (id === null || tab === 'sources') {
      setContentLoading(false)
      setContent(null)
      setContentError(null)
      return
    }
    setContentLoading(true)
    setContentError(null)
    fetchContent(id)
      .then(value => {
        if (sequence !== contentSeq.current) return
        setContent(value)
        setContentLoading(false)
      })
      .catch(error => {
        if (sequence !== contentSeq.current) return
        setContent(null)
        setContentError(errorMessage(error))
        setContentLoading(false)
      })
  }, [selectedId, tab, contentNonce, fetchContent])

  useEffect(() => {
    if (activeView === null || selectedId === null || tab === 'sources') return
    const exists = tab === 'skills'
      ? activeView.skills.some(item => item.id === selectedId)
      : activeView.rules.some(item => item.id === selectedId)
    if (!exists) {
      setSelectedId(null)
      setContent(null)
      setContentError(null)
    }
  }, [activeView, selectedId, tab])

  const changeScope = (next: SkillScope): void => {
    if (next === scope || !canLeave()) return
    setScopeState(next)
    writeStorage(STORAGE_SCOPE, next)
    dirtyRef.current = false
  }

  const changeWorkspace = (next: string): void => {
    if (next === workspaceId || !canLeave()) return
    setStoredWorkspaceId(next)
    writeStorage(STORAGE_WORKSPACE, next)
    dirtyRef.current = false
  }

  const selectTab = (next: Tab): void => {
    if (next === tab || !canLeave()) return
    setTabState(next)
    setSelectedId(null)
    setContent(null)
    setContentError(null)
    setQuery('')
    dirtyRef.current = false
  }

  const selectItem = (id: string): void => {
    if (id === selectedId || !canLeave()) return
    setSelectedId(id)
    setContent(null)
    setContentError(null)
    dirtyRef.current = false
  }

  const refresh = async (): Promise<void> => {
    if (!canLeave()) return
    dirtyRef.current = false
    await loadView()
    setContentNonce(value => value + 1)
    setEditorEpoch(value => value + 1)
  }

  const onMutated = useCallback(async (): Promise<void> => {
    await loadView()
    setContentNonce(value => value + 1)
  }, [loadView])

  const onDeleted = useCallback(async (): Promise<void> => {
    setSelectedId(null)
    setContent(null)
    setContentError(null)
    await loadView()
  }, [loadView])

  const onCreated = async (id: string): Promise<void> => {
    setCreating(false)
    setTabState('skills')
    setQuery('')
    await loadView()
    setSelectedId(id)
    setContentNonce(value => value + 1)
  }

  const selectedSkill = tab === 'skills' && activeView !== null && selectedId !== null
    ? activeView.skills.find(item => item.id === selectedId) ?? null
    : null
  const selectedRule = tab === 'rules' && activeView !== null && selectedId !== null
    ? activeView.rules.find(item => item.id === selectedId) ?? null
    : null
  const currentContent = content !== null && content.id === selectedId ? content : null

  const normalizedQuery = query.trim().toLowerCase()
  const visibleSkills = activeView === null ? [] : activeView.skills.filter(item => {
    if (normalizedQuery === '') return true
    return `${item.name} ${item.description} ${item.path} ${item.sourceKey}`.toLowerCase().includes(normalizedQuery)
  })
  const visibleRules = activeView === null ? [] : activeView.rules
    .filter(item => item.exists && (normalizedQuery === '' || `${item.path} ${item.role}`.toLowerCase().includes(normalizedQuery)))
    .slice()
    .sort((a, b) => a.order - b.order)
  let main: ReactNode
  if (scope === 'project' && workspaceId === '') {
    main = (
      <div className="sr-empty sr-emptyWide">
        <h2 className="sr-emptyTitle">{t('empty.noWorkspace.title')}</h2>
        <p className="sr-emptyBody">{t('empty.noWorkspace.body')}</p>
      </div>
    )
  } else if (activeView === null) {
    main = loadError !== null
      ? (
          <div className="sr-empty sr-emptyWide">
            <p className="sr-errorText">{fill(t('common.loadError'), { message: loadError })}</p>
            <button type="button" className="sr-btn" onClick={() => { void loadView() }}>{t('actions.retry')}</button>
          </div>
        )
      : <div className="sr-empty sr-emptyWide">{t('common.loading')}</div>
  } else if (tab === 'sources') {
    main = (
      <div className="sr-main sr-mainSources">
        <SourcesView view={activeView} t={t} openPlugins={openPlugins} />
      </div>
    )
  } else {
    main = (
      <div className="sr-main">
        <aside className="sr-sidebar" aria-label={tab === 'skills' ? t('tab.skills') : t('tab.rules')}>
          <div className="sr-sideHead">
            <input
              className="sr-input sr-search"
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder={tab === 'skills' ? t('search.skills') : t('search.rules')}
              aria-label={tab === 'skills' ? t('search.skills') : t('search.rules')}
            />
            {tab === 'skills' ? (
              <button type="button" className="sr-btn sr-btnPrimary sr-btnSm" onClick={() => setCreating(true)}>
                {t('actions.newSkill')}
              </button>
            ) : (
              <RuleCreateMenu rules={activeView.rules} onPick={selectItem} t={t} />
            )}
          </div>
          <div className="sr-list" role="list">
            {tab === 'skills' ? (
              visibleSkills.length === 0 ? (
                <div className="sr-listEmpty">
                  {activeView.skills.length === 0 ? (
                    <strong>{t('skills.empty.title')}</strong>
                  ) : t('search.none')}
                </div>
              ) : visibleSkills.map(item => (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  className="sr-row"
                  data-active={item.id === selectedId}
                  onClick={() => selectItem(item.id)}
                >
                  <span className="sr-rowTop">
                    <span className="sr-rowName">{item.name}</span>
                  </span>
                  <span className="sr-rowDesc">{item.description || '—'}</span>
                  <span className="sr-rowMeta">
                    <SkillBadges item={item} t={t} />
                  </span>
                </button>
              ))
            ) : (
              visibleRules.length === 0 ? (
                <div className="sr-listEmpty">
                  {activeView.rules.some(item => item.exists) === false ? (
                    <strong>{t('rules.empty.title')}</strong>
                  ) : t('search.none')}
                </div>
              ) : visibleRules.map(item => (
                <button
                  key={item.id}
                  type="button"
                  role="listitem"
                  className="sr-row"
                  data-active={item.id === selectedId}
                  onClick={() => selectItem(item.id)}
                  title={item.path}
                >
                  <span className="sr-rowTop">
                    <span className="sr-rowName">{filenameOfRule(item.path)}</span>
                  </span>
                  <span className="sr-rowDesc">{shortDir(splitPath(item.path).slice(0, -1).join('/'))}</span>
                  <span className="sr-rowMeta">
                    <RuleBadges item={item} t={t} />
                  </span>
                </button>
              ))
            )}
          </div>
        </aside>
        <section className="sr-detail" aria-live="polite">
          {selectedId === null ? (
            <div className="sr-detailEmpty">
              <p>{t('detail.select')}</p>
            </div>
          ) : contentError !== null ? (
            <div className="sr-detailEmpty">
              <p className="sr-errorText">{contentError}</p>
              <button type="button" className="sr-btn" onClick={() => setContentNonce(value => value + 1)}>{t('actions.retry')}</button>
            </div>
          ) : currentContent === null ? (
            <div className="sr-detailEmpty">{contentLoading ? t('common.loading') : t('detail.select')}</div>
          ) : tab === 'skills' ? (
            selectedSkill === null ? (
              <div className="sr-detailEmpty">{t('common.loading')}</div>
            ) : selectedSkill.valid && selectedSkill.editable ? (
              <SkillEditor
                key={`${selectedSkill.id}:${editorEpoch}:${currentContent.revision ?? 'none'}`}
                api={api}
                item={selectedSkill}
                content={currentContent}
                scope={scope}
                workspaceId={workspaceId}
                t={t}
                onDirtyChange={markDirty}
                onMutated={onMutated}
                onDeleted={onDeleted}
              />
            ) : (
              <SkillView item={selectedSkill} content={currentContent} t={t} api={api} scope={scope} workspaceId={workspaceId} onDeleted={onDeleted} />
            )
          ) : selectedRule === null ? (
            <div className="sr-detailEmpty">{t('common.loading')}</div>
          ) : (
            <RuleEditor
              key={`${selectedRule.id}:${editorEpoch}:${currentContent.revision ?? 'new'}`}
              api={api}
              item={selectedRule}
              content={currentContent}
              scope={scope}
              workspaceId={workspaceId}
              t={t}
              onDirtyChange={markDirty}
              onMutated={onMutated}
              onDeleted={onDeleted}
            />
          )}
        </section>
      </div>
    )
  }

  return (
    <div className="sr-root">
      <style>{cssText}</style>
      <header className="sr-top">
        <div className="sr-titleRow">
          <h1 className="sr-title">{t('title')}</h1>
          <button type="button" className="sr-btn sr-btnSm" disabled={status === 'loading'} onClick={() => { void refresh() }}>
            {t('actions.refresh')}
          </button>
        </div>
        <div className="sr-scopeRow">
          <div className="sr-segmented" role="group" aria-label={t('title')}>
            <button type="button" className="sr-segBtn" aria-pressed={scope === 'global'} onClick={() => changeScope('global')}>
              {t('scope.global')}
            </button>
            <button
              type="button"
              className="sr-segBtn"
              aria-pressed={scope === 'project'}
              disabled={workspaceItems.length === 0}
              title={workspaceItems.length === 0 ? t('sources.workspaceNeeded') : undefined}
              onClick={() => changeScope('project')}
            >
              {t('scope.project')}
            </button>
          </div>
          {scope === 'project' ? (
            <WorkspaceMenu items={workspaceItems} value={workspaceId} onChange={changeWorkspace} t={t} />
          ) : null}
        </div>
        <div className="sr-tabs" role="tablist" aria-label={t('title')}>
          {TABS.map(item => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              className="sr-tab"
              onClick={() => selectTab(item)}
            >
              {t(`tab.${item}`)}
            </button>
          ))}
        </div>
      </header>
      {main}
      {creating && activeView !== null ? (
        <CreateSkillDialog
          api={api}
          view={activeView}
          scope={scope}
          workspaceId={workspaceId}
          t={t}
          onClose={() => setCreating(false)}
          onCreated={onCreated}
        />
      ) : null}
    </div>
  )
}

interface SkillEditorProps {
  readonly api: SkillsRulesApi
  readonly item: SkillItem
  readonly content: ReadValue
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly t: Translate
  readonly onDirtyChange: (dirty: boolean) => void
  readonly onMutated: () => Promise<void>
  readonly onDeleted: () => Promise<void>
}

function SkillOverview({ item, content, t, actions }: {
  readonly item: SkillItem
  readonly content: ReadValue
  readonly t: Translate
  readonly actions?: ReactNode
}): ReactNode {
  const body = bodyOfContent(content.content)
  return (
    <div className="sr-skillView">
      <div className="sr-skillHeader">
        <div className="sr-skillHeaderMain">
          <div className="sr-skillNameRow">
            <h2 className="sr-skillName">{item.name}</h2>
            <SkillBadges item={item} t={t} />
          </div>
          {item.description.trim() !== '' ? <p className="sr-skillDescription">{item.description}</p> : null}
        </div>
        {actions !== undefined ? <div className="sr-skillActions">{actions}</div> : null}
      </div>
      <div className="sr-skillMeta">
        {item.flags.userInvocable
          ? <code className="sr-skillCommand">/{item.name}</code>
          : <span className="sr-metaMuted">{t('skills.view.userDisabled')}</span>}
        <span className={item.flags.modelInvocable ? 'sr-metaLabel' : 'sr-metaLabel sr-metaMuted'}>
          {t(item.flags.modelInvocable ? 'skills.view.modelInvocable' : 'skills.view.modelDisabled')}
        </span>
        <span className="sr-metaLabel">{sourceLabel(t, item.sourceKey)}</span>
      </div>
      {item.whenToUse.trim() !== '' ? (
        <section className="sr-skillSection">
          <h3 className="sr-skillSectionTitle">{t('skills.whenToUse')}</h3>
          <p className="sr-skillWhen">{item.whenToUse}</p>
        </section>
      ) : null}
      <section className="sr-skillSection">
        <h3 className="sr-skillSectionTitle">{t('skills.contentTitle')}</h3>
        {body.trim() === ''
          ? <p className="sr-muted">{t('common.none')}</p>
          : <MarkdownBody source={body} />}
      </section>
      <div className="sr-skillPath" title={item.path}>{item.path}</div>
    </div>
  )
}

function SkillEditor({ api, item, content, scope, workspaceId, t, onDirtyChange, onMutated, onDeleted }: SkillEditorProps): ReactNode {
  const baseline = useMemo<SkillDraft>(() => draftFromSkill(item, content.content), [item, content.content])
  const [draft, setDraft] = useState<SkillDraft>(baseline)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = editing && !sameSkillDraft(draft, baseline)

  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => () => {
    onDirtyChange(false)
  }, [onDirtyChange])

  const change = (next: Partial<SkillDraft>): void => {
    setDraft(current => ({ ...current, ...next }))
    setError(null)
  }

  const beginEdit = (): void => {
    setDraft(baseline)
    setEditing(true)
    setError(null)
  }

  const cancelEdit = (): void => {
    if (dirty && !window.confirm(t('common.discard'))) return
    setDraft(baseline)
    setEditing(false)
    setError(null)
  }

  const save = async (): Promise<void> => {
    if (busy) return
    if (draft.description.trim() === '') {
      setError(t('skills.description.required'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.saveSkill({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: content.revision ?? '',
        description: draft.description,
        whenToUse: draft.whenToUse,
        userInvocable: draft.userInvocable,
        modelInvocable: draft.modelInvocable,
        body: draft.body,
      })
      await onMutated()
      setBusy(false)
      setEditing(false)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (busy) return
    if (!window.confirm(fill(t('common.deleteSkillBody'), { path: item.path }))) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteItem({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: content.revision ?? '',
      })
      await onDeleted()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <div aria-busy={busy}>
        <SkillOverview
          item={item}
          content={content}
          t={t}
          actions={(
            <>
              <button type="button" className="sr-btn sr-btnPrimary sr-btnSm" onClick={beginEdit}>
                {t('actions.edit')}
              </button>
              <button type="button" className="sr-btn sr-btnDanger sr-btnSm" disabled={busy} onClick={() => { void remove() }}>
                {busy ? t('actions.deleting') : t('actions.delete')}
              </button>
            </>
          )}
        />
        {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      </div>
    )
  }

  return (
    <div className="sr-editor" aria-busy={busy}>
      <div className="sr-detailHead">
        <div className="sr-detailHeading">
          <div className="sr-detailTitleRow">
            <h2 className="sr-detailTitle">{item.name}</h2>
            <SkillBadges item={item} t={t} />
          </div>
          <div className="sr-path" title={item.path}>{item.path}</div>
        </div>
      </div>
      <div className="sr-fieldGrid">
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.description')}</span>
          <input
            className="sr-input"
            value={draft.description}
            disabled={busy}
            onChange={event => change({ description: event.target.value })}
          />
        </label>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.whenToUse')}</span>
          <input
            className="sr-input"
            value={draft.whenToUse}
            disabled={busy}
            onChange={event => change({ whenToUse: event.target.value })}
          />
        </label>
      </div>
      <fieldset className="sr-fieldset">
        <legend className="sr-fieldLabel">{t('skills.flags')}</legend>
        <div className="sr-checks">
          <label className="sr-check">
            <input
              type="checkbox"
              checked={draft.userInvocable}
              disabled={busy}
              onChange={event => change({ userInvocable: event.target.checked })}
            />
            <span>
              <span className="sr-checkTitle">{t('skills.userInvocable')}</span>
              <span className="sr-checkHint">{fill(t('skills.userInvocable.hint'), { name: item.name })}</span>
            </span>
          </label>
          <label className="sr-check">
            <input
              type="checkbox"
              checked={draft.modelInvocable}
              disabled={busy}
              onChange={event => change({ modelInvocable: event.target.checked })}
            />
            <span>
              <span className="sr-checkTitle">{t('skills.modelInvocable')}</span>
              <span className="sr-checkHint">{t('skills.modelInvocable.hint')}</span>
            </span>
          </label>
        </div>
      </fieldset>
      <label className="sr-field sr-fieldBody">
        <span className="sr-fieldLabel">{t('skills.body')}</span>
        <textarea
          className="sr-textarea"
          value={draft.body}
          disabled={busy}
          rows={18}
          spellCheck={false}
          onChange={event => change({ body: event.target.value })}
        />
      </label>
      {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      <div className="sr-footer">
        {dirty ? <span className="sr-unsaved">{t('common.unsaved')}</span> : null}
        <span className="sr-spacer" />
        <button type="button" className="sr-btn" disabled={busy} onClick={cancelEdit}>
          {t('actions.cancel')}
        </button>
        <button type="button" className="sr-btn sr-btnPrimary" disabled={busy || !dirty} onClick={() => { void save() }}>
          {busy ? t('actions.saving') : t('actions.save')}
        </button>
      </div>
    </div>
  )
}

function SkillView({ item, content, t, api, scope, workspaceId, onDeleted }: {
  readonly item: SkillItem
  readonly content: ReadValue
  readonly t: Translate
  readonly api: SkillsRulesApi
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly onDeleted: () => Promise<void>
}): ReactNode {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async (): Promise<void> => {
    if (!item.editable || busy) return
    if (!window.confirm(fill(t('common.deleteSkillBody'), { path: item.path }))) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteItem({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: content.revision ?? '',
      })
      await onDeleted()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  const actions = item.editable ? (
    <button type="button" className="sr-btn sr-btnDanger sr-btnSm" disabled={busy} onClick={() => { void remove() }}>
      {busy ? t('actions.deleting') : t('actions.delete')}
    </button>
  ) : null

  if (item.valid) {
    return (
      <>
        <SkillOverview item={item} content={content} t={t} actions={actions} />
        {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      </>
    )
  }

  return (
    <div className="sr-skillView">
      <div className="sr-skillHeader">
        <div className="sr-skillHeaderMain">
          <div className="sr-skillNameRow">
            <h2 className="sr-skillName">{item.name}</h2>
            <SkillBadges item={item} t={t} />
          </div>
          {item.description.trim() !== '' ? <p className="sr-skillDescription">{item.description}</p> : null}
        </div>
        {actions !== null ? <div className="sr-skillActions">{actions}</div> : null}
      </div>
      <div className="sr-warningBlock">
        <ul className="sr-issues">
          {item.issues.map(issue => <li key={issue}>{issue}</li>)}
        </ul>
      </div>
      <div className="sr-skillPath" title={item.path}>{item.path}</div>
      {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
    </div>
  )
}

interface RuleEditorProps {
  readonly api: SkillsRulesApi
  readonly item: RuleItem
  readonly content: ReadValue
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly t: Translate
  readonly onDirtyChange: (dirty: boolean) => void
  readonly onMutated: () => Promise<void>
  readonly onDeleted: () => Promise<void>
}

function RuleEditor({ api, item, content, scope, workspaceId, t, onDirtyChange, onMutated, onDeleted }: RuleEditorProps): ReactNode {
  const baseline = content.exists ? content.content : ''
  const [draft, setDraft] = useState(baseline)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dirty = draft !== baseline

  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => () => {
    onDirtyChange(false)
  }, [onDirtyChange])

  const save = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await api.saveRule({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: item.exists ? content.revision : null,
        content: draft,
      })
      await onMutated()
      setBusy(false)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (busy || !item.exists) return
    if (!window.confirm(fill(t('common.deleteRuleBody'), { path: item.path }))) return
    setBusy(true)
    setError(null)
    try {
      await api.deleteItem({
        ...locationOf({ scope, workspaceId }),
        id: item.id,
        expectedRevision: content.revision ?? '',
      })
      await onDeleted()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  const canSave = !busy && dirty && (item.exists || draft.trim() !== '')

  return (
    <div className="sr-editor" aria-busy={busy}>
      <div className="sr-detailHead">
        <div className="sr-detailHeading">
          <div className="sr-detailTitleRow">
            <h2 className="sr-detailTitle">{filenameOfRule(item.path)}</h2>
            <RuleBadges item={item} t={t} />
          </div>
          <div className="sr-path" title={item.path}>{item.path}</div>
        </div>
        {item.exists ? (
          <button type="button" className="sr-btn sr-btnDanger sr-btnSm" disabled={busy} onClick={() => { void remove() }}>
            {busy ? t('actions.deleting') : t('actions.delete')}
          </button>
        ) : null}
      </div>
      <label className="sr-field sr-fieldBody">
        <span className="sr-fieldLabel">{t('rules.content')}</span>
        <textarea
          className="sr-textarea"
          value={draft}
          disabled={busy}
          rows={20}
          spellCheck={false}
          onChange={event => { setDraft(event.target.value); setError(null) }}
        />
      </label>
      {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
      <div className="sr-footer">
        {dirty ? <span className="sr-unsaved">{t('common.unsaved')}</span> : null}
        <span className="sr-spacer" />
        {item.exists ? (
          <button type="button" className="sr-btn" disabled={busy || !dirty} onClick={() => { setDraft(baseline); setError(null) }}>
            {t('actions.revert')}
          </button>
        ) : null}
        <button type="button" className="sr-btn sr-btnPrimary" disabled={!canSave} onClick={() => { void save() }}>
          {busy ? t('actions.saving') : item.exists ? t('actions.save') : t('rules.create')}
        </button>
      </div>
    </div>
  )
}

function SourcesView({ view, t, openPlugins }: {
  readonly view: SkillsRulesView
  readonly t: Translate
  readonly openPlugins: () => void
}): ReactNode {
  const existingRules = view.rules.filter(item => item.exists)
  return (
    <div className="sr-sources">
      <section className="sr-sourceSection">
        <h2 className="sr-sourceHeading">{t('sources.skills')}</h2>
        <div className="sr-sourceList">
          {view.sources.map(source => (
            <div key={source.key} className="sr-sourceRow">
              <span className="sr-rank">{source.rank}</span>
              <span className="sr-sourceInfo">
                <span className="sr-sourceName">{sourceLabel(t, source.key)}</span>
                <span className="sr-path">{source.path}</span>
              </span>
              {!source.editable ? <span className="sr-sourceState">{t('sources.readOnly')}</span> : null}
            </div>
          ))}
        </div>
      </section>
      <section className="sr-sourceSection">
        <h2 className="sr-sourceHeading">{t('sources.rules')}</h2>
        {existingRules.length === 0 ? (
          <p className="sr-muted">{t('common.none')}</p>
        ) : (
          <div className="sr-sourceList">
            {existingRules.map(rule => (
              <div key={rule.id} className="sr-sourceRow">
                <span className="sr-rank">{rule.order + 1}</span>
                <span className="sr-sourceInfo">
                  <span className="sr-sourceName">{baseName(rule.path)}</span>
                  <span className="sr-path">{rule.path}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="sr-sourceSection">
        <div className="sr-sourceHeadRow">
          <h2 className="sr-sourceHeading">{t('sources.config')}</h2>
          <button type="button" className="sr-btn sr-btnSm" onClick={openPlugins}>{t('actions.openPlugins')}</button>
        </div>
        <dl className="sr-configList">
          <div className="sr-configRow"><dt>{t('sources.dshHome')}</dt><dd>{view.config.dshHome}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.agentsHome')}</dt><dd>{view.config.agentsHome}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.bundledDir')}</dt><dd>{view.config.bundledSkillDir ?? t('sources.unset')}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.instructionFiles')}</dt><dd>{view.config.instructionFiles.join(', ')}</dd></div>
          <div className="sr-configRow"><dt>{t('sources.localInstructionFiles')}</dt><dd>{view.config.localInstructionFiles.join(', ')}</dd></div>
        </dl>
      </section>
    </div>
  )
}

function CreateSkillDialog({ api, view, scope, workspaceId, t, onClose, onCreated }: {
  readonly api: SkillsRulesApi
  readonly view: SkillsRulesView
  readonly scope: SkillScope
  readonly workspaceId: string
  readonly t: Translate
  readonly onClose: () => void
  readonly onCreated: (id: string) => Promise<void>
}): ReactNode {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [whenToUse, setWhenToUse] = useState('')
  const [userInvocable, setUserInvocable] = useState(true)
  const [modelInvocable, setModelInvocable] = useState(true)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  const rootPath = view.sources.find(source => source.key === (scope === 'project' ? 'project-dsh' : 'user-dsh'))?.path ?? ''
  const target = joinPath(rootPath, name.trim() || '…', 'SKILL.md')

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (busy) return
    const trimmedName = name.trim()
    if (!isSkillName(trimmedName)) {
      setError(t('skills.name.invalid'))
      return
    }
    if (description.trim() === '') {
      setError(t('skills.description.required'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const request: CreateSkillRequest = {
        ...locationOf({ scope, workspaceId }),
        name: trimmedName,
        description,
        whenToUse,
        userInvocable,
        modelInvocable,
        body,
      }
      const result = await api.createSkill(request)
      await onCreated(result.id)
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <div
      className="sr-backdrop"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <form className="sr-modal" role="dialog" aria-modal="true" aria-labelledby="sr-create-title" onSubmit={event => { void submit(event) }}>
        <div className="sr-modalHead">
          <h2 id="sr-create-title" className="sr-modalTitle">{t('skills.create.title')}</h2>
          <button type="button" className="sr-iconBtn" aria-label={t('actions.cancel')} disabled={busy} onClick={onClose}>×</button>
        </div>
        <p className="sr-target" title={target}>{fill(t('skills.create.target'), { path: target })}</p>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.name')}</span>
          <input
            className="sr-input"
            value={name}
            disabled={busy}
            autoFocus
            onChange={event => setName(event.target.value)}
          />
        </label>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.description')}</span>
          <input
            className="sr-input"
            value={description}
            disabled={busy}
            onChange={event => setDescription(event.target.value)}
          />
        </label>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.whenToUse')}</span>
          <input
            className="sr-input"
            value={whenToUse}
            disabled={busy}
            onChange={event => setWhenToUse(event.target.value)}
          />
        </label>
        <fieldset className="sr-fieldset">
          <legend className="sr-fieldLabel">{t('skills.flags')}</legend>
          <div className="sr-checks">
            <label className="sr-check">
              <input type="checkbox" checked={userInvocable} disabled={busy} onChange={event => setUserInvocable(event.target.checked)} />
              <span className="sr-checkTitle">{t('skills.userInvocable')}</span>
            </label>
            <label className="sr-check">
              <input type="checkbox" checked={modelInvocable} disabled={busy} onChange={event => setModelInvocable(event.target.checked)} />
              <span className="sr-checkTitle">{t('skills.modelInvocable')}</span>
            </label>
          </div>
        </fieldset>
        <label className="sr-field">
          <span className="sr-fieldLabel">{t('skills.body')}</span>
          <textarea
            className="sr-textarea sr-modalTextarea"
            value={body}
            disabled={busy}
            rows={8}
            spellCheck={false}
            onChange={event => setBody(event.target.value)}
          />
        </label>
        {error !== null ? <p className="sr-errorText" role="alert">{error}</p> : null}
        <div className="sr-modalActions">
          <button type="button" className="sr-btn" disabled={busy} onClick={onClose}>{t('actions.cancel')}</button>
          <button type="submit" className="sr-btn sr-btnPrimary" disabled={busy}>
            {busy ? t('actions.creating') : t('actions.create')}
          </button>
        </div>
      </form>
    </div>
  )
}
