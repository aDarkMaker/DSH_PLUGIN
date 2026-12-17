export const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function isSkillName(value) {
    return SKILL_NAME_PATTERN.test(value);
}
//# sourceMappingURL=types.js.map