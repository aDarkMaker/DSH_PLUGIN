export interface NativeWindowOutcome {
    readonly ok: boolean;
    readonly error?: string;
}
export interface NativeDirectoryOutcome {
    readonly ok: boolean;
    readonly path?: string | null;
    readonly error?: string;
}
export declare function pickNativeDirectory(sessionId: string, title?: string, defaultPath?: string): Promise<NativeDirectoryOutcome>;
export declare function openNativeWindow(url: string, sessionId: string): Promise<NativeWindowOutcome>;
//# sourceMappingURL=native-window.d.ts.map