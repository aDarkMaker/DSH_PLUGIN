import {
  useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode,
} from 'react'
import type { ReadValue, SkillScope, SkillsRulesView } from '../types.ts'
import { errorMessage } from './api.ts'
import { RuleCreateMenu, WorkspaceMenu } from './SkillsRulesMenus.tsx'
import { SkillEditor, SkillView } from './SkillViews.tsx'
import { RuleEditor, SourcesView } from './RuleViews.tsx'
import { CreateSkillDialog } from './CreateSkillDialog.tsx'
import {
  RuleBadges, SkillBadges, fill, filenameOfRule, locationOf, shortDir, splitPath,
  type SkillsRulesPageProps, type Tab,
} from './skills-rules-page-shared.tsx'
import cssText from './styles.css'

export type { WorkspaceEntry, WorkspaceListSource } from './skills-rules-page-shared.tsx'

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
