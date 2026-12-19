export const SKIN_BRAND_IDS = [
    'claude',
    'cursor',
    'codex',
    'github-copilot',
    'gemini-cli',
    'windsurf',
    'cline',
    'opencode',
    'zed',
    'trae',
    'amp',
    'jetbrains',
];
export const DEFAULT_SKIN_BRAND = 'claude';
export function isSkinBrand(value) {
    return typeof value === 'string' && SKIN_BRAND_IDS.includes(value);
}
//# sourceMappingURL=types.js.map