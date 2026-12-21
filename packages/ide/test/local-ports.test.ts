import { describe, expect, test } from 'bun:test'
import { filterProjectPorts, parseListeningPorts, parseProcessCwds, parseWindowsPortData } from '../src/local-ports.ts'

describe('IDE port listing', () => {
  test('groups duplicate listeners by PID and port while keeping all addresses', () => {
    const output = [
      'p707', 'cControlCenter', 'f9', 'n*:7000', 'f10', 'n*:7000',
      'p123', 'cnode', 'f22', 'n127.0.0.1:5173', 'f23', 'n[::1]:5173',
      'p123', 'cnode', 'f24', 'n127.0.0.1:3000',
      'p44', 'cpostgres', 'f5', 'n127.0.0.1:5432',
    ].join('\n')
    const listeners = parseListeningPorts(output)
    expect(listeners).toEqual([
      { port: 3000, addresses: ['127.0.0.1'], pid: 123, process: 'node' },
      { port: 5173, addresses: ['127.0.0.1', '[::1]'], pid: 123, process: 'node' },
      { port: 5432, addresses: ['127.0.0.1'], pid: 44, process: 'postgres' },
      { port: 7000, addresses: ['*'], pid: 707, process: 'ControlCenter' },
    ])
  })

  test('ignores malformed or out-of-range port records', () => {
    expect(parseListeningPorts('p9\ncnode\nn127.0.0.1:not-a-port\nn127.0.0.1:70000\n')).toEqual([])
    expect(parseListeningPorts('')).toEqual([])
  })

  test('keeps only listeners whose process cwd is inside the project', () => {
    const cwds = parseProcessCwds([
      'p101', 'cnode', 'fcwd', 'n/work/shop',
      'p102', 'cnode', 'fcwd', 'n/work/shop/packages/web',
      'p103', 'cnode', 'fcwd', 'n/work/shop-other',
      'p104', 'cnode', 'fcwd', 'n/work',
      'p105', 'cworker', 'fcwd', 'n/work/shop/apps/api', 'f7', 'n/work/shop/not-the-cwd',
    ].join('\n'))
    expect([...cwds]).toEqual([
      [101, '/work/shop'],
      [102, '/work/shop/packages/web'],
      [103, '/work/shop-other'],
      [104, '/work'],
      [105, '/work/shop/apps/api'],
    ])
    const listeners = [101, 102, 103, 104, 105, 999].map(pid => ({
      port: 3000 + pid,
      addresses: ['127.0.0.1'],
      pid,
      process: 'node',
    }))
    expect(filterProjectPorts(listeners, cwds, '/work/shop/').map(listener => listener.pid)).toEqual([101, 102, 105])
    expect(filterProjectPorts([{ port: 3000, addresses: ['*'] }], cwds, '/work/shop')).toEqual([])
  })

  test('keeps Windows listeners whose process command or executable belongs to the project', () => {
    const output = JSON.stringify({
      connections: [
        { LocalAddress: '127.0.0.1', LocalPort: 5173, OwningProcess: 101 },
        { LocalAddress: '::', LocalPort: 3000, OwningProcess: 102 },
        { LocalAddress: '127.0.0.1', LocalPort: 4000, OwningProcess: 103 },
      ],
      processes: [
        { ProcessId: 101, Name: 'node.exe', CommandLine: '"C:\\Program Files\\nodejs\\node.exe" scripts\\dev.js', ExecutablePath: 'C:\\work\\shop\\node_modules\\.bin\\x' },
        { ProcessId: 102, Name: 'node.exe', CommandLine: 'node server.js', ExecutablePath: 'C:\\work\\shop-other\\node.exe' },
        { ProcessId: 103, Name: 'deno.exe', CommandLine: 'deno run "C:/work/shop/tools/server.ts"', ExecutablePath: 'C:\\tools\\deno.exe' },
      ],
    })
    expect(parseWindowsPortData(output, 'C:\\work\\shop')).toEqual([
      { port: 4000, addresses: ['127.0.0.1'], pid: 103, process: 'deno.exe' },
      { port: 5173, addresses: ['127.0.0.1'], pid: 101, process: 'node.exe' },
    ])
  })
})
