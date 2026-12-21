export interface NativeWindowOutcome {
    readonly ok: boolean;
    readonly error?: string;
}
export declare function openNativeWindow(url: string, sessionId: string): Promise<NativeWindowOutcome>;
//# sourceMappingURL=native-window.d.ts.map