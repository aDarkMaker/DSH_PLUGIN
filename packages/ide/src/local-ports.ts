import { execFile } from 'node:child_process'
import { realpath } from 'node:fs/promises'
import { isAbsolute, relative as relativePath, resolve, sep } from 'node:path'
import type { IdePortInfo } from './types.ts'

function runLsof(command: string, args: readonly string[], signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(command, args, {
      signal,
      timeout: 6000,
      maxBuffer: 4 * 1024 * 1024,
    }, (error, stdout) => {
      if (error !== null && String((error as { readonly code?: unknown }).code) !== '1') {
        reject(error)
        return
      }
      resolve(stdout)
    })
  })
}

function runPowerShell(script: string, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      signal,
      timeout: 9000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
    }, (error, stdout) => {
      if (error !== null) {
        reject(error)
        return
      }
      resolve(stdout)
    })
  })
}

interface WindowsProcessData {
  readonly ProcessId?: unknown
  readonly Name?: unknown
  readonly CommandLine?: unknown
  readonly ExecutablePath?: unknown
}

interface WindowsConnectionData {
  readonly LocalAddress?: unknown
  readonly LocalPort?: unknown
  readonly OwningProcess?: unknown
}

function stringsFrom(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(item => typeof item === 'string' ? [item] : [])
  return typeof value === 'string' ? [value] : []
}

function normalizedWindowsPath(value: string): string {
  return value.replaceAll('\\', '/').replace(/\/+$/, '').toLowerCase()
}

function mentionsProjectRoot(value: string, root: string): boolean {
  const text = value.replaceAll('\\', '/').toLowerCase()
  const normalizedRoot = normalizedWindowsPath(root)
  if (normalizedRoot === '') return false
  let offset = text.indexOf(normalizedRoot)
  while (offset >= 0) {
    const next = text[offset + normalizedRoot.length]
    if (next === undefined || next === '/' || next === '"' || next === "'" || /\s/.test(next)) return true
    offset = text.indexOf(normalizedRoot, offset + 1)
  }
  return false
}

export function parseWindowsPortData(output: string, projectRoot: string): IdePortInfo[] {
  const parsed = JSON.parse(output) as { readonly connections?: unknown; readonly processes?: unknown }
  const processRows = (Array.isArray(parsed.processes) ? parsed.processes : parsed.processes === undefined ? [] : [parsed.processes]) as WindowsProcessData[]
  const connectionRows = (Array.isArray(parsed.connections) ? parsed.connections : parsed.connections === undefined ? [] : [parsed.connections]) as WindowsConnectionData[]
  const projects = new Map<number, { name?: string; matches: boolean }>()
  for (const row of processRows) {
    const pid = Number(row.ProcessId)
    if (!Number.isSafeInteger(pid) || pid <= 0) continue
    const commandLine = stringsFrom(row.CommandLine).join(' ')
    const executable = stringsFrom(row.ExecutablePath).join(' ')
    projects.set(pid, {
      ...(typeof row.Name === 'string' ? { name: row.Name } : {}),
      matches: mentionsProjectRoot(commandLine, projectRoot) || mentionsProjectRoot(executable, projectRoot),
    })
  }
  const listeners = new Map<string, { port: number; addresses: Set<string>; pid: number; process?: string }>()
  for (const row of connectionRows) {
    const port = Number(row.LocalPort)
    const pid = Number(row.OwningProcess)
    if (!Number.isSafeInteger(port) || port <= 0 || port > 65535 || !Number.isSafeInteger(pid) || pid <= 0) continue
    if (projects.get(pid)?.matches !== true) continue
    const address = typeof row.LocalAddress === 'string' ? row.LocalAddress : '*'
    const key = `${pid}:${port}`
    const existing = listeners.get(key)
    if (existing === undefined) {
      listeners.set(key, {
        port, addresses: new Set([address]), pid,
        ...(projects.get(pid)?.name === undefined ? {} : { process: projects.get(pid)!.name }),
      })
    } else {
      existing.addresses.add(address)
    }
  }
  return [...listeners.values()]
    .map(listener => ({
      port: listener.port,
      addresses: [...listener.addresses].sort(),
      pid: listener.pid,
      ...(listener.process === undefined ? {} : { process: listener.process }),
    }))
    .sort((left, right) => left.port - right.port || (left.pid ?? 0) - (right.pid ?? 0))
}

export function parseListeningPorts(output: string): IdePortInfo[] {
  const listeners = new Map<string, { port: number; addresses: Set<string>; pid?: number; process?: string }>()
  let pid: number | undefined
  let process: string | undefined
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('p')) {
      const parsed = Number(line.slice(1))
      pid = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
    } else if (line.startsWith('c')) {
      process = line.slice(1) || undefined
    } else if (line.startsWith('n')) {
      const name = line.slice(1).split('->', 1)[0] ?? ''
      const separator = name.lastIndexOf(':')
      if (separator < 0) continue
      const port = Number(name.slice(separator + 1))
      if (!Number.isSafeInteger(port) || port <= 0 || port > 65535) continue
      const address = name.slice(0, separator) || '*'
      const key = `${pid ?? 0}:${port}`
      const existing = listeners.get(key)
      if (existing === undefined) {
        listeners.set(key, {
          port,
          addresses: new Set([address]),
          ...(pid === undefined ? {} : { pid }),
          ...(process === undefined ? {} : { process }),
        })
      } else {
        existing.addresses.add(address)
        if (existing.process === undefined && process !== undefined) existing.process = process
        if (existing.pid === undefined && pid !== undefined) existing.pid = pid
      }
    }
  }
  return [...listeners.values()]
    .map(listener => ({
      port: listener.port,
      addresses: [...listener.addresses].sort(),
      ...(listener.pid === undefined ? {} : { pid: listener.pid }),
      ...(listener.process === undefined ? {} : { process: listener.process }),
    }))
    .sort((left, right) => left.port - right.port || (left.pid ?? 0) - (right.pid ?? 0))
}

export function parseProcessCwds(output: string): ReadonlyMap<number, string> {
  const cwds = new Map<number, string>()
  let pid: number | undefined
  let cwdField = false
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('p')) {
      const parsed = Number(line.slice(1))
      pid = Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
      cwdField = false
    } else if (line === 'fcwd') {
      cwdField = true
    } else if (line.startsWith('f')) {
      cwdField = false
    } else if (line.startsWith('n') && cwdField && pid !== undefined) {
      cwds.set(pid, line.slice(1))
      cwdField = false
    }
  }
  return cwds
}

export function filterProjectPorts(
  listeners: readonly IdePortInfo[],
  cwds: ReadonlyMap<number, string>,
  projectRoot: string,
): IdePortInfo[] {
  const root = resolve(projectRoot)
  return listeners.filter(listener => {
    if (listener.pid === undefined) return false
    const cwd = cwds.get(listener.pid)
    if (cwd === undefined) return false
    const relative = relativePath(root, cwd)
    return relative === '' || (relative !== '..' && !relative.startsWith(`..${sep}`) && !isAbsolute(relative))
  })
}

export async function listLocalListeningPorts(projectRoot: string, signal: AbortSignal): Promise<IdePortInfo[]> {
  if (process.platform === 'win32') {
    const script = [
      "$connections=@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.OwningProcess -gt 0 } | Select-Object LocalAddress,LocalPort,OwningProcess)",
      "$processes=@(Get-CimInstance Win32_Process | Select-Object ProcessId,Name,CommandLine,ExecutablePath)",
      "[PSCustomObject]@{connections=$connections;processes=$processes} | ConvertTo-Json -Depth 4 -Compress",
    ].join('; ')
    return parseWindowsPortData(await runPowerShell(script, signal), projectRoot)
  }
  if (process.platform !== 'darwin' && process.platform !== 'linux') {
    throw new Error('Port listing is not supported on this platform.')
  }
  const command = process.platform === 'darwin' ? '/usr/sbin/lsof' : 'lsof'
  const root = await realpath(projectRoot).catch(() => projectRoot)
  const listeners = parseListeningPorts(await runLsof(command, ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpcn'], signal))
  const pids = [...new Set(listeners.flatMap(listener => listener.pid === undefined ? [] : [listener.pid]))]
  if (pids.length === 0) return []
  const cwds = parseProcessCwds(await runLsof(command, [
    '-nP', '-a', '-d', 'cwd', '-p', pids.join(','), '-Fpcn',
  ], signal))
  return filterProjectPorts(listeners, cwds, root)
}
