import { StreamLanguage } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { css } from '@codemirror/lang-css'
import { go } from '@codemirror/lang-go'
import { html } from '@codemirror/lang-html'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { markdown } from '@codemirror/lang-markdown'
import { python } from '@codemirror/lang-python'
import { rust } from '@codemirror/lang-rust'
import { sql } from '@codemirror/lang-sql'
import { yaml } from '@codemirror/lang-yaml'
import { c, cpp, csharp, dart, java, kotlin, scala } from '@codemirror/legacy-modes/mode/clike'
import { diff } from '@codemirror/legacy-modes/mode/diff'
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile'
import { lua } from '@codemirror/legacy-modes/mode/lua'
import { powerShell } from '@codemirror/legacy-modes/mode/powershell'
import { properties } from '@codemirror/legacy-modes/mode/properties'
import { ruby } from '@codemirror/legacy-modes/mode/ruby'
import { sass } from '@codemirror/legacy-modes/mode/sass'
import { shell } from '@codemirror/legacy-modes/mode/shell'
import { swift } from '@codemirror/legacy-modes/mode/swift'
import { toml } from '@codemirror/legacy-modes/mode/toml'
import { xml } from '@codemirror/legacy-modes/mode/xml'

export function fileLanguageKey(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase()
  const dot = name.lastIndexOf('.')
  if (dot > 0) return name.slice(dot + 1)
  if (name === 'dockerfile') return 'dockerfile'
  return ''
}

export function languageName(path: string): string {
  switch (fileLanguageKey(path)) {
    case 'ts': case 'mts': case 'cts': return 'TypeScript'
    case 'tsx': return 'TSX'
    case 'js': case 'mjs': case 'cjs': return 'JavaScript'
    case 'jsx': return 'JSX'
    case 'json': case 'jsonc': return 'JSON'
    case 'css': case 'less': return 'CSS'
    case 'scss': return 'SCSS'
    case 'sass': return 'Sass'
    case 'html': case 'htm': return 'HTML'
    case 'xml': case 'svg': return 'XML'
    case 'md': case 'mdx': return 'Markdown'
    case 'py': return 'Python'
    case 'rs': return 'Rust'
    case 'go': return 'Go'
    case 'yaml': case 'yml': return 'YAML'
    case 'sql': return 'SQL'
    case 'sh': case 'bash': case 'zsh': return 'Shell'
    case 'c': case 'h': return 'C'
    case 'cc': case 'cpp': case 'cxx': case 'hh': case 'hpp': case 'hxx': return 'C++'
    case 'cs': return 'C#'
    case 'java': return 'Java'
    case 'kt': case 'kts': return 'Kotlin'
    case 'scala': return 'Scala'
    case 'dart': return 'Dart'
    case 'swift': return 'Swift'
    case 'lua': return 'Lua'
    case 'rb': return 'Ruby'
    case 'ps1': case 'psm1': return 'PowerShell'
    case 'toml': return 'TOML'
    case 'diff': case 'patch': return 'Diff'
    case 'dockerfile': return 'Dockerfile'
    case 'ini': case 'properties': case 'conf': return 'Properties'
    default: return 'Plain text'
  }
}

export function languageForPath(path: string): Extension {
  switch (fileLanguageKey(path)) {
    case 'tsx': return javascript({ typescript: true, jsx: true })
    case 'ts': case 'mts': case 'cts': return javascript({ typescript: true })
    case 'jsx': return javascript({ jsx: true })
    case 'js': case 'mjs': case 'cjs': return javascript()
    case 'json': case 'jsonc': return json()
    case 'css': case 'scss': case 'less': return css()
    case 'sass': return StreamLanguage.define(sass)
    case 'html': case 'htm': return html()
    case 'xml': case 'svg': return StreamLanguage.define(xml)
    case 'md': case 'mdx': return markdown()
    case 'py': return python()
    case 'rs': return rust()
    case 'go': return go()
    case 'yaml': case 'yml': return yaml()
    case 'sql': return sql()
    case 'sh': case 'bash': case 'zsh': return StreamLanguage.define(shell)
    case 'c': case 'h': return StreamLanguage.define(c)
    case 'cc': case 'cpp': case 'cxx': case 'hh': case 'hpp': case 'hxx': return StreamLanguage.define(cpp)
    case 'cs': return StreamLanguage.define(csharp)
    case 'java': return StreamLanguage.define(java)
    case 'kt': case 'kts': return StreamLanguage.define(kotlin)
    case 'scala': return StreamLanguage.define(scala)
    case 'dart': return StreamLanguage.define(dart)
    case 'swift': return StreamLanguage.define(swift)
    case 'lua': return StreamLanguage.define(lua)
    case 'rb': return StreamLanguage.define(ruby)
    case 'ps1': case 'psm1': return StreamLanguage.define(powerShell)
    case 'toml': return StreamLanguage.define(toml)
    case 'diff': case 'patch': return StreamLanguage.define(diff)
    case 'dockerfile': return StreamLanguage.define(dockerFile)
    case 'ini': case 'properties': case 'conf': return StreamLanguage.define(properties)
    default: return []
  }
}
