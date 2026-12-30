/* eslint-disable -- auto-generated wasm-bindgen TypeScript declarations */

/**
 * Generates a full `BaseCase` Rust source file from JSON-encoded `Step[]` and `ProgramOptions`.
 *
 * # Errors
 *
 * Returns a JS error string if `steps_json` or `options_json` cannot be decoded.
 */
export function basecase_program_wasm(steps_json: string, options_json: string): string;

/**
 * Generates unindented `BaseCase` statements JSON (`{ lines: string[] }`) for one `Step`.
 *
 * # Errors
 *
 * Returns a JS error string if `step_json` cannot be decoded.
 */
export function basecase_statements_wasm(step_json: string): string;

/**
 * Generates a full `sb_cdp` Rust source file from JSON-encoded `Step[]` and `ProgramOptions`.
 *
 * # Errors
 *
 * Returns a JS error string if `steps_json` or `options_json` cannot be decoded.
 */
export function cdp_program_wasm(steps_json: string, options_json: string): string;

/**
 * Generates unindented `sb_cdp` statements JSON (`{ lines, imports }`) for one `Step`.
 *
 * # Errors
 *
 * Returns a JS error string if `step_json` cannot be decoded.
 */
export function cdp_statements_wasm(step_json: string): string;

/**
 * Formats `s` as safe single-line `//` comment body text.
 */
export function comment_text_wasm(s: string): string;

/**
 * Converts a test script into JSON-serialized `ConvertResult`.
 *
 * # Errors
 *
 * Returns a JS error string if `options_json` is malformed or conversion fails.
 */
export function convert_script_wasm(source: string, options_json: string): string;

/**
 * Detects the source test format (`"selenium-ide"`, `"playwright"`, `"puppeteer"`, `"python-sb"`).
 */
export function detect_format_wasm(source: string): string;

/**
 * Formats `s` as a `RECORDED_*` environment variable name.
 */
export function env_name_wasm(s: string): string;

/**
 * Formats `s` as a safe Rust function identifier.
 */
export function fn_ident_wasm(s: string): string;

/**
 * Parses a Chrome DevTools Recorder (`@puppeteer/replay`) JSON string into JSON-encoded `Step[]`.
 *
 * # Errors
 *
 * Returns a JS error string if `recording_json` is invalid JSON.
 */
export function from_replay_wasm(recording_json: string): string;

/**
 * Generates an `ExportedFile` JSON payload for `format` (`"cdp"`, `"basecase"`, `"devtools"`).
 *
 * # Errors
 *
 * Returns a JS error string if JSON inputs are invalid or `format` is unknown.
 */
export function generate_code_wasm(format: string, steps_json: string, options_json: string): string;

/**
 * Formats `s` as a safely escaped Rust string literal.
 */
export function rust_str_wasm(s: string): string;

/**
 * Formats `raw` as a `snake_case` Rust test identifier, using `fallback` when empty.
 */
export function test_ident_wasm(raw: string, fallback: string): string;

/**
 * Converts JSON-encoded `Step[]` and `ReplayOptions` into a `@puppeteer/replay` JSON string.
 *
 * # Errors
 *
 * Returns a JS error string if `steps_json` or `options_json` cannot be decoded.
 */
export function to_replay_wasm(steps_json: string, options_json: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly basecase_program_wasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly basecase_statements_wasm: (a: number, b: number) => [number, number, number, number];
    readonly cdp_program_wasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly cdp_statements_wasm: (a: number, b: number) => [number, number, number, number];
    readonly comment_text_wasm: (a: number, b: number) => [number, number];
    readonly convert_script_wasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly detect_format_wasm: (a: number, b: number) => [number, number];
    readonly env_name_wasm: (a: number, b: number) => [number, number];
    readonly fn_ident_wasm: (a: number, b: number) => [number, number];
    readonly from_replay_wasm: (a: number, b: number) => [number, number, number, number];
    readonly generate_code_wasm: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly rust_str_wasm: (a: number, b: number) => [number, number];
    readonly test_ident_wasm: (a: number, b: number, c: number, d: number) => [number, number];
    readonly to_replay_wasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
