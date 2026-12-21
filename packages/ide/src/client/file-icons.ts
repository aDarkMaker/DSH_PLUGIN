// File-type icons are static Iconify vscode-icons SVGs (MIT), stored under assets/file-icons.
import astro from './assets/file-icons/astro.svg'
import audio from './assets/file-icons/audio.svg'
import bun from './assets/file-icons/bun.svg'
import c from './assets/file-icons/c.svg'
import cheader from './assets/file-icons/cheader.svg'
import clojure from './assets/file-icons/clojure.svg'
import cmake from './assets/file-icons/cmake.svg'
import config from './assets/file-icons/config.svg'
import cpp from './assets/file-icons/cpp.svg'
import cppheader from './assets/file-icons/cppheader.svg'
import csharp from './assets/file-icons/csharp.svg'
import css from './assets/file-icons/css.svg'
import csv from './assets/file-icons/csv.svg'
import dartlang from './assets/file-icons/dartlang.svg'
import docker from './assets/file-icons/docker.svg'
import dotenv from './assets/file-icons/dotenv.svg'
import editorconfig from './assets/file-icons/editorconfig.svg'
import elixir from './assets/file-icons/elixir.svg'
import erlang from './assets/file-icons/erlang.svg'
import eslint from './assets/file-icons/eslint.svg'
import excel from './assets/file-icons/excel.svg'
import file from './assets/file-icons/file.svg'
import folder from './assets/file-icons/folder.svg'
import folder_opened from './assets/file-icons/folder-opened.svg'
import font from './assets/file-icons/font.svg'
import fsharp from './assets/file-icons/fsharp.svg'
import git from './assets/file-icons/git.svg'
import go from './assets/file-icons/go.svg'
import gradle from './assets/file-icons/gradle.svg'
import graphql from './assets/file-icons/graphql.svg'
import groovy from './assets/file-icons/groovy.svg'
import haskell from './assets/file-icons/haskell.svg'
import html from './assets/file-icons/html.svg'
import image from './assets/file-icons/image.svg'
import java from './assets/file-icons/java.svg'
import js_official from './assets/file-icons/js-official.svg'
import json from './assets/file-icons/json.svg'
import json_schema from './assets/file-icons/json-schema.svg'
import json5 from './assets/file-icons/json5.svg'
import kotlin from './assets/file-icons/kotlin.svg'
import less from './assets/file-icons/less.svg'
import license from './assets/file-icons/license.svg'
import lua from './assets/file-icons/lua.svg'
import markdown from './assets/file-icons/markdown.svg'
import mdx from './assets/file-icons/mdx.svg'
import nix from './assets/file-icons/nix.svg'
import npm from './assets/file-icons/npm.svg'
import objectivec from './assets/file-icons/objectivec.svg'
import objectivecpp from './assets/file-icons/objectivecpp.svg'
import patch from './assets/file-icons/patch.svg'
import pdf from './assets/file-icons/pdf.svg'
import php from './assets/file-icons/php.svg'
import pnpm from './assets/file-icons/pnpm.svg'
import powerpoint from './assets/file-icons/powerpoint.svg'
import powershell from './assets/file-icons/powershell.svg'
import prettier from './assets/file-icons/prettier.svg'
import prisma from './assets/file-icons/prisma.svg'
import protobuf from './assets/file-icons/protobuf.svg'
import python from './assets/file-icons/python.svg'
import reactjs from './assets/file-icons/reactjs.svg'
import reactts from './assets/file-icons/reactts.svg'
import ruby from './assets/file-icons/ruby.svg'
import rust from './assets/file-icons/rust.svg'
import sass from './assets/file-icons/sass.svg'
import scala from './assets/file-icons/scala.svg'
import scss from './assets/file-icons/scss.svg'
import shell from './assets/file-icons/shell.svg'
import solidity from './assets/file-icons/solidity.svg'
import sql from './assets/file-icons/sql.svg'
import svelte from './assets/file-icons/svelte.svg'
import svg from './assets/file-icons/svg.svg'
import swift from './assets/file-icons/swift.svg'
import tailwind from './assets/file-icons/tailwind.svg'
import tex from './assets/file-icons/tex.svg'
import text from './assets/file-icons/text.svg'
import toml from './assets/file-icons/toml.svg'
import tsconfig from './assets/file-icons/tsconfig.svg'
import typescript from './assets/file-icons/typescript.svg'
import video from './assets/file-icons/video.svg'
import vim from './assets/file-icons/vim.svg'
import vue from './assets/file-icons/vue.svg'
import word from './assets/file-icons/word.svg'
import xml from './assets/file-icons/xml.svg'
import yaml from './assets/file-icons/yaml.svg'
import yarn from './assets/file-icons/yarn.svg'
import zip from './assets/file-icons/zip.svg'
import zsh from './assets/file-icons/zsh.svg'

const sources = {
  'astro': astro,
  'audio': audio,
  'bun': bun,
  'c': c,
  'cheader': cheader,
  'clojure': clojure,
  'cmake': cmake,
  'config': config,
  'cpp': cpp,
  'cppheader': cppheader,
  'csharp': csharp,
  'css': css,
  'csv': csv,
  'dartlang': dartlang,
  'docker': docker,
  'dotenv': dotenv,
  'editorconfig': editorconfig,
  'elixir': elixir,
  'erlang': erlang,
  'eslint': eslint,
  'excel': excel,
  'file': file,
  'folder': folder,
  'folder-opened': folder_opened,
  'font': font,
  'fsharp': fsharp,
  'git': git,
  'go': go,
  'gradle': gradle,
  'graphql': graphql,
  'groovy': groovy,
  'haskell': haskell,
  'html': html,
  'image': image,
  'java': java,
  'js-official': js_official,
  'json': json,
  'json-schema': json_schema,
  'json5': json5,
  'kotlin': kotlin,
  'less': less,
  'license': license,
  'lua': lua,
  'markdown': markdown,
  'mdx': mdx,
  'nix': nix,
  'npm': npm,
  'objectivec': objectivec,
  'objectivecpp': objectivecpp,
  'patch': patch,
  'pdf': pdf,
  'php': php,
  'pnpm': pnpm,
  'powerpoint': powerpoint,
  'powershell': powershell,
  'prettier': prettier,
  'prisma': prisma,
  'protobuf': protobuf,
  'python': python,
  'reactjs': reactjs,
  'reactts': reactts,
  'ruby': ruby,
  'rust': rust,
  'sass': sass,
  'scala': scala,
  'scss': scss,
  'shell': shell,
  'solidity': solidity,
  'sql': sql,
  'svelte': svelte,
  'svg': svg,
  'swift': swift,
  'tailwind': tailwind,
  'tex': tex,
  'text': text,
  'toml': toml,
  'tsconfig': tsconfig,
  'typescript': typescript,
  'video': video,
  'vim': vim,
  'vue': vue,
  'word': word,
  'xml': xml,
  'yaml': yaml,
  'yarn': yarn,
  'zip': zip,
  'zsh': zsh,
} as const

export type FileIconId = keyof typeof sources

const uris = Object.fromEntries(Object.entries(sources).map(([id, svg]) => [id, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`])) as Record<FileIconId, string>

const byName: Readonly<Record<string, FileIconId>> = {
  'package.json': 'npm',
  'package-lock.json': 'npm',
  'npm-shrinkwrap.json': 'npm',
  '.npmrc': 'npm',
  'pnpm-lock.yaml': 'pnpm',
  'pnpm-workspace.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  '.yarnrc': 'yarn',
  '.yarnrc.yml': 'yarn',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
  'bunfig.toml': 'bun',
  'dockerfile': 'docker',
  'docker-compose.yml': 'docker',
  'docker-compose.yaml': 'docker',
  'compose.yml': 'docker',
  'compose.yaml': 'docker',
  '.gitignore': 'git',
  '.gitattributes': 'git',
  '.gitmodules': 'git',
  '.gitconfig': 'git',
  '.env': 'dotenv',
  '.editorconfig': 'editorconfig',
  'license': 'license',
  'license.md': 'license',
  'license.txt': 'license',
  'copying': 'license',
  'makefile': 'cmake',
  'cmakelists.txt': 'cmake',
  'gemfile': 'ruby',
  'rakefile': 'ruby',
  'procfile': 'config',
  'tsconfig.json': 'tsconfig',
  'jsconfig.json': 'config',
  '.eslintrc': 'eslint',
  '.eslintrc.js': 'eslint',
  '.eslintrc.cjs': 'eslint',
  '.eslintrc.json': 'eslint',
  '.eslintrc.yml': 'eslint',
  '.prettierrc': 'prettier',
  '.prettierrc.js': 'prettier',
  '.prettierrc.cjs': 'prettier',
  '.prettierrc.json': 'prettier',
  '.prettierrc.yml': 'prettier',
  'tailwind.config.js': 'tailwind',
  'tailwind.config.ts': 'tailwind',
  'tailwind.config.cjs': 'tailwind',
  'postcss.config.js': 'config',
  'postcss.config.cjs': 'config',
  'vite.config.ts': 'config',
  'vite.config.js': 'config',
  'next.config.js': 'config',
  'next.config.mjs': 'config',
  'next.config.ts': 'config',
}

const byExtension: Readonly<Record<string, FileIconId>> = {
  ts: 'typescript', mts: 'typescript', cts: 'typescript', tsx: 'reactts',
  js: 'js-official', mjs: 'js-official', cjs: 'js-official', jsx: 'reactjs',
  json: 'json', json5: 'json5', jsonc: 'json', webmanifest: 'json-schema', geojson: 'json-schema',
  md: 'markdown', markdown: 'markdown', mdx: 'mdx',
  css: 'css', scss: 'scss', sass: 'sass', less: 'less',
  html: 'html', htm: 'html', xml: 'xml', plist: 'xml',
  vue: 'vue', svelte: 'svelte', astro: 'astro',
  py: 'python', pyi: 'python', pyw: 'python',
  rs: 'rust', go: 'go', yaml: 'yaml', yml: 'yaml', toml: 'toml', sql: 'sql', sqlite: 'sql',
  sh: 'shell', bash: 'shell', zsh: 'zsh', fish: 'shell', ps1: 'powershell', psm1: 'powershell', psd1: 'powershell',
  java: 'java', kt: 'kotlin', kts: 'kotlin', rb: 'ruby', php: 'php', swift: 'swift', cs: 'csharp',
  c: 'c', h: 'cheader', cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hpp: 'cppheader', hh: 'cppheader', hxx: 'cppheader',
  m: 'objectivec', mm: 'objectivecpp', dart: 'dartlang', lua: 'lua', graphql: 'graphql', gql: 'graphql', prisma: 'prisma',
  ex: 'elixir', exs: 'elixir', erl: 'erlang', hrl: 'erlang', clj: 'clojure', cljs: 'clojure', cljc: 'clojure', edn: 'clojure',
  fs: 'fsharp', fsi: 'fsharp', fsx: 'fsharp', scala: 'scala', sc: 'scala', groovy: 'groovy', gradle: 'gradle',
  hs: 'haskell', lhs: 'haskell', nix: 'nix', proto: 'protobuf', sol: 'solidity', vim: 'vim',
  tex: 'tex', latex: 'tex', csv: 'csv', xls: 'excel', xlsx: 'excel', doc: 'word', docx: 'word', ppt: 'powerpoint', pptx: 'powerpoint',
  pdf: 'pdf', zip: 'zip', gz: 'zip', tgz: 'zip', rar: 'zip', '7z': 'zip',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', bmp: 'image', ico: 'image', avif: 'image', svg: 'svg',
  mp3: 'audio', wav: 'audio', flac: 'audio', ogg: 'audio', m4a: 'audio', mp4: 'video', mov: 'video', mkv: 'video', webm: 'video', avi: 'video',
  woff: 'font', woff2: 'font', ttf: 'font', otf: 'font', txt: 'text', log: 'text', patch: 'patch', diff: 'patch',
  env: 'dotenv', ini: 'config', cfg: 'config', conf: 'config', lock: 'config', map: 'json-schema', tsv: 'csv',
}

function extensionOf(name: string): string {
  const lower = name.toLowerCase()
  const last = lower.lastIndexOf('.')
  return last < 0 ? '' : lower.slice(last + 1)
}

export function fileIconFor(name: string, kind: 'file' | 'directory' | 'other', expanded = false): string {
  if (kind === 'directory') return uris[expanded ? 'folder-opened' : 'folder']
  if (kind !== 'file') return uris.file
  const lower = name.toLowerCase()
  if (lower.startsWith('.env')) return uris.dotenv
  if (lower.startsWith('tsconfig') && lower.endsWith('.json')) return uris.tsconfig
  if (lower.startsWith('dockerfile')) return uris.docker
  if (lower.startsWith('docker-compose')) return uris.docker
  if (lower.startsWith('.eslintrc')) return uris.eslint
  if (lower.startsWith('.prettierrc')) return uris.prettier
  if (/^license(?:[.-]|$)/.test(lower)) return uris.license
  const byNameIcon = byName[lower]
  if (byNameIcon !== undefined) return uris[byNameIcon]
  const byExtensionIcon = byExtension[extensionOf(lower)]
  if (byExtensionIcon !== undefined) return uris[byExtensionIcon]
  if (lower.startsWith('readme')) return uris.markdown
  return uris.file
}
