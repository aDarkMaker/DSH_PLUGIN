import type { IdePortInfo } from './types.ts';
export declare function parseWindowsPortData(output: string, projectRoot: string): IdePortInfo[];
export declare function parseListeningPorts(output: string): IdePortInfo[];
export declare function parseProcessCwds(output: string): ReadonlyMap<number, string>;
export declare function filterProjectPorts(listeners: readonly IdePortInfo[], cwds: ReadonlyMap<number, string>, projectRoot: string): IdePortInfo[];
export declare function listLocalListeningPorts(projectRoot: string, signal: AbortSignal): Promise<IdePortInfo[]>;
//# sourceMappingURL=local-ports.d.ts.map