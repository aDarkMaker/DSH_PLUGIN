import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { defaultStoreEnvironment, SkillsRulesStore } from './store.ts'
import type {
  CreateSkillRequest,
  DeleteRequest,
  ItemRef,
  ListRequest,
  MutationValue,
  ReadValue,
  SaveRuleRequest,
  SaveSkillRequest,
  SkillsRulesView,
  WorkspaceInfo,
} from './types.ts'

interface WorkspaceRecord {
  readonly id: string
  readonly path: string
  readonly title: string
}

interface WorkspaceRegistry {
  list(): readonly WorkspaceRecord[]
}

interface HostContext extends Context {
  readonly workspaceRegistry?: WorkspaceRegistry
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    skillsRules: SkillsRulesService
  }
}

export class SkillsRulesService extends TypertRemoteService {
  static inject = ['workspaceRegistry']

  private readonly store: SkillsRulesStore

  constructor(ctx: Context) {
    super(ctx, 'skillsRules')
    this.store = new SkillsRulesStore(defaultStoreEnvironment())
  }

  private resolveWorkspace(workspaceId: string | undefined): WorkspaceInfo | null {
    if (workspaceId === undefined || workspaceId === '') return null
    const registry = (this.ctx as HostContext).workspaceRegistry
    if (registry === undefined) throw new Error('Workspace registry is unavailable')
    const record = registry.list().find(candidate => String(candidate.id) === workspaceId)
    if (record === undefined) throw new Error('Workspace not found')
    return { workspaceId, title: record.title, path: record.path }
  }

  private workspaceOf(request: { readonly scope: string; readonly workspaceId?: string }): WorkspaceInfo | null {
    return request.scope === 'project' ? this.resolveWorkspace(request.workspaceId) : null
  }

  @Remote('list')
  list(request: ListRequest): Promise<SkillsRulesView> {
    return this.store.list(request, this.workspaceOf(request))
  }

  @Remote('read')
  read(request: ItemRef): Promise<ReadValue> {
    return this.store.read(request, this.workspaceOf(request))
  }

  @Remote('saveSkill')
  saveSkill(request: SaveSkillRequest): Promise<MutationValue> {
    return this.store.saveSkill(request, this.workspaceOf(request))
  }

  @Remote('createSkill')
  createSkill(request: CreateSkillRequest): Promise<MutationValue> {
    return this.store.createSkill(request, this.workspaceOf(request))
  }

  @Remote('saveRule')
  saveRule(request: SaveRuleRequest): Promise<MutationValue> {
    return this.store.saveRule(request, this.workspaceOf(request))
  }

  @Remote('deleteItem')
  deleteItem(request: DeleteRequest): Promise<MutationValue> {
    return this.store.deleteItem(request, this.workspaceOf(request))
  }
}

export type * from './types.ts'

export default SkillsRulesService
