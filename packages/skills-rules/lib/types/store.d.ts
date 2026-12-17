import { type CreateSkillRequest, type DeleteRequest, type ItemRef, type ListRequest, type MutationValue, type ReadValue, type SaveRuleRequest, type SaveSkillRequest, type SkillScope, type SkillsRulesView, type WorkspaceInfo } from './types.ts';
export interface StoreEnvironment {
    readonly dshHome: string;
    readonly agentsHome: string;
    readonly bundledSkillDir: string | null;
}
export interface SkillRoot {
    readonly key: string;
    readonly scope: SkillScope;
    readonly rank: number;
    readonly path: string;
    readonly editable: boolean;
}
export declare function defaultStoreEnvironment(): StoreEnvironment;
export declare class SkillsRulesStore {
    private readonly env;
    constructor(env?: StoreEnvironment);
    private skillRoots;
    private config;
    private scopeContext;
    list(request: ListRequest, workspaceInput?: WorkspaceInfo | null): Promise<SkillsRulesView>;
    private scanSkills;
    private toSkillItem;
    private scanRules;
    private locateSkill;
    private locateRule;
    read(request: ItemRef, workspaceInput?: WorkspaceInfo | null): Promise<ReadValue>;
    saveSkill(request: SaveSkillRequest, workspaceInput?: WorkspaceInfo | null): Promise<MutationValue>;
    createSkill(request: CreateSkillRequest, workspaceInput?: WorkspaceInfo | null): Promise<MutationValue>;
    saveRule(request: SaveRuleRequest, workspaceInput?: WorkspaceInfo | null): Promise<MutationValue>;
    private assertManagedRule;
    deleteItem(request: DeleteRequest, workspaceInput?: WorkspaceInfo | null): Promise<MutationValue>;
}
//# sourceMappingURL=store.d.ts.map