import type { SkinBrand } from '../types.ts'
import amp from './assets/brands/amp.svg'
import claude from './assets/brands/claude.svg'
import cline from './assets/brands/cline.svg'
import codex from './assets/brands/codex.svg'
import cursor from './assets/brands/cursor.svg'
import gemini from './assets/brands/gemini-cli.svg'
import copilot from './assets/brands/github-copilot.svg'
import jetbrains from './assets/brands/jetbrains.svg'
import opencode from './assets/brands/opencode.svg'
import trae from './assets/brands/trae.svg'
import windsurf from './assets/brands/windsurf.svg'
import zed from './assets/brands/zed.svg'

function sizedLogo(svg: string): string {
  return svg.replace('<svg ', '<svg style="display:block;width:100%;height:100%" ')
}

export const BRAND_LOGOS: Record<SkinBrand, string> = {
  claude: sizedLogo(claude),
  cursor: sizedLogo(cursor),
  codex: sizedLogo(codex),
  'github-copilot': sizedLogo(copilot),
  'gemini-cli': sizedLogo(gemini),
  windsurf: sizedLogo(windsurf),
  cline: sizedLogo(cline),
  opencode: sizedLogo(opencode),
  zed: sizedLogo(zed),
  trae: sizedLogo(trae),
  amp: sizedLogo(amp),
  jetbrains: sizedLogo(jetbrains),
}

export interface BrandOption {
  readonly id: SkinBrand
  readonly label: string
}

export const BRAND_OPTIONS: readonly BrandOption[] = [
  { id: 'claude', label: 'Claude' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'codex', label: 'Codex' },
  { id: 'github-copilot', label: 'GitHub Copilot' },
  { id: 'gemini-cli', label: 'Gemini CLI' },
  { id: 'windsurf', label: 'Windsurf' },
  { id: 'cline', label: 'Cline' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'zed', label: 'Zed' },
  { id: 'trae', label: 'Trae' },
  { id: 'amp', label: 'Amp' },
  { id: 'jetbrains', label: 'JetBrains' },
]

export function brandLabel(brand: SkinBrand): string {
  return BRAND_OPTIONS.find(option => option.id === brand)?.label ?? 'Claude'
}
