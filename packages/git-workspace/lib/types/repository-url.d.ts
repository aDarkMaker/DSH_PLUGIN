export type RepositoryUrlResult = {
    readonly ok: true;
    readonly url: string;
    readonly suggestedName: string;
} | {
    readonly ok: false;
    readonly reason: string;
};
export declare function normalizeRepositoryUrl(input: string): RepositoryUrlResult;
export declare function validateDirectoryName(input: string): string | undefined;
//# sourceMappingURL=repository-url.d.ts.map