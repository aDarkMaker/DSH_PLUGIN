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
} from '../types.ts'

export type RemoteResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown }

export interface SkillsRulesRemote {
  list(request: ListRequest): Promise<RemoteResult<SkillsRulesView>>
  read(request: ItemRef): Promise<RemoteResult<ReadValue>>
  saveSkill(request: SaveSkillRequest): Promise<RemoteResult<MutationValue>>
  createSkill(request: CreateSkillRequest): Promise<RemoteResult<MutationValue>>
  saveRule(request: SaveRuleRequest): Promise<RemoteResult<MutationValue>>
  deleteItem(request: DeleteRequest): Promise<RemoteResult<MutationValue>>
}

export interface SkillsRulesApi {
  list(request: ListRequest): Promise<SkillsRulesView>
  read(request: ItemRef): Promise<ReadValue>
  saveSkill(request: SaveSkillRequest): Promise<MutationValue>
  createSkill(request: CreateSkillRequest): Promise<MutationValue>
  saveRule(request: SaveRuleRequest): Promise<MutationValue>
  deleteItem(request: DeleteRequest): Promise<MutationValue>
}

function textOfError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { readonly message?: unknown; readonly code?: unknown }
    if (typeof candidate.message === 'string' && candidate.message.trim() !== '') return candidate.message
    if (typeof candidate.code === 'string') return candidate.code
  }
  return String(error)
}

export function errorMessage(error: unknown): string {
  return textOfError(error)
}

export function createSkillsRulesApi(service: SkillsRulesRemote): SkillsRulesApi {
  const call = async <T>(invoke: () => Promise<RemoteResult<T>>): Promise<T> => {
    const result = await invoke()
    if (!result.ok) throw new Error(textOfError(result.error))
    return result.value
  }
  return {
    list: request => call(() => service.list(request)),
    read: request => call(() => service.read(request)),
    saveSkill: request => call(() => service.saveSkill(request)),
    createSkill: request => call(() => service.createSkill(request)),
    saveRule: request => call(() => service.saveRule(request)),
    deleteItem: request => call(() => service.deleteItem(request)),
  }
}
