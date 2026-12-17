import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { CreateSkillRequest, DeleteRequest, ItemRef, ListRequest, MutationValue, ReadValue, SaveRuleRequest, SaveSkillRequest, SkillsRulesView } from './types.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        skillsRules: SkillsRulesService;
    }
}
export declare class SkillsRulesService extends TypertRemoteService {
    static inject: string[];
    private readonly store;
    constructor(ctx: Context);
    private resolveWorkspace;
    private workspaceOf;
    list(request: ListRequest): Promise<SkillsRulesView>;
    read(request: ItemRef): Promise<ReadValue>;
    saveSkill(request: SaveSkillRequest): Promise<MutationValue>;
    createSkill(request: CreateSkillRequest): Promise<MutationValue>;
    saveRule(request: SaveRuleRequest): Promise<MutationValue>;
    deleteItem(request: DeleteRequest): Promise<MutationValue>;
}
export type * from './types.ts';
export default SkillsRulesService;
//# sourceMappingURL=index.d.ts.map