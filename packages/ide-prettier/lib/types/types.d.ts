export interface IdePrettierFormatRequest {
    readonly filepath: string;
    readonly content: string;
}
export interface IdePrettierFormatValue {
    readonly content: string;
    readonly changed: boolean;
}
export type IdePrettierFormatResult = {
    readonly ok: true;
    readonly value: IdePrettierFormatValue;
} | {
    readonly ok: false;
    readonly error: string;
};
//# sourceMappingURL=types.d.ts.map