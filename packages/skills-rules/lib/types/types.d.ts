export type SkillScope = 'global' | 'project';
export type RuleRole = 'global' | 'base' | 'local';
export interface WorkspaceInfo {
    readonly workspaceId: string;
    readonly title: string;
    readonly path: string;
}
export interface SkillFlags {
    readonly userInvocable: boolean;
    readonly modelInvocable: boolean;
}
export interface SkillItem {
    readonly id: string;
    readonly name: string;
    readonly description: string;
    readonly whenToUse: string;
    readonly scope: SkillScope;
    readonly sourceKey: string;
    readonly rank: number;
    readonly path: string;
    readonly format: 'directory' | 'file';
    readonly editable: boolean;
    readonly shadowedBy: string | null;
    readonly flags: SkillFlags;
    readonly valid: boolean;
    readonly issues: readonly string[];
    readonly size: number;
}
export interface RuleItem {
    readonly id: string;
    readonly path: string;
    readonly scope: SkillScope;
    readonly role: RuleRole;
    readonly order: number;
    readonly exists: boolean;
    readonly editable: boolean;
    readonly size: number;
}
export interface SourceItem {
    readonly key: string;
    readonly scope: SkillScope;
    readonly rank: number;
    readonly path: string;
    readonly exists: boolean;
    readonly editable: boolean;
}
export interface SkillsRulesConfig {
    readonly dshHome: string;
    readonly agentsHome: string;
    readonly bundledSkillDir: string | null;
    readonly instructionFiles: readonly string[];
    readonly localInstructionFiles: readonly string[];
}
export interface SkillsRulesView {
    readonly scope: SkillScope;
    readonly workspace: WorkspaceInfo | null;
    readonly projectRoot: string | null;
    readonly skills: readonly SkillItem[];
    readonly rules: readonly RuleItem[];
    readonly sources: readonly SourceItem[];
    readonly config: SkillsRulesConfig;
}
export interface ListRequest {
    readonly scope: SkillScope;
    readonly workspaceId?: string;
}
export interface ItemRef {
    readonly scope: SkillScope;
    readonly workspaceId?: string;
    readonly id: string;
}
export interface ReadValue {
    readonly id: string;
    readonly kind: 'skill' | 'rule';
    readonly exists: boolean;
    readonly content: string;
    readonly revision: string | null;
}
export interface SkillDescription {
    readonly description: string;
    readonly whenToUse: string;
    readonly userInvocable: boolean;
    readonly modelInvocable: boolean;
    readonly body: string;
    readonly revision: string;
}
export interface SaveSkillRequest extends ItemRef {
    readonly expectedRevision: string;
    readonly description: string;
    readonly whenToUse: string;
    readonly userInvocable: boolean;
    readonly modelInvocable: boolean;
    readonly body: string;
}
export interface CreateSkillRequest {
    readonly scope: SkillScope;
    readonly workspaceId?: string;
    readonly name: string;
    readonly description: string;
    readonly whenToUse: string;
    readonly userInvocable: boolean;
    readonly modelInvocable: boolean;
    readonly body: string;
}
export interface SaveRuleRequest extends ItemRef {
    readonly expectedRevision: string | null;
    readonly content: string;
}
export interface DeleteRequest extends ItemRef {
    readonly expectedRevision: string;
}
export interface MutationValue {
    readonly id: string;
    readonly revision: string;
}
export declare const SKILL_NAME_PATTERN: RegExp;
export declare function isSkillName(value: string): boolean;
//# sourceMappingURL=types.d.ts.map