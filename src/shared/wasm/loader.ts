// Synchronous loader for the Rust+WASM converter and codegen engine (`crates/converter-wasm`).
// Embeds the compiled WebAssembly binary via JSON word array so Chrome MV3, Firefox MV3,
// and `bun test` all instantiate synchronously with zero network (`fetch`) calls.

import {
  basecase_program_wasm,
  basecase_statements_wasm,
  cdp_program_wasm,
  cdp_statements_wasm,
  comment_text_wasm,
  convert_script_wasm,
  detect_format_wasm,
  env_name_wasm,
  fn_ident_wasm,
  from_replay_wasm,
  generate_code_wasm,
  initSync,
  rust_str_wasm,
  test_ident_wasm,
  to_replay_wasm,
} from "./converter_wasm.js";
import wasmData from "./converter_wasm_bytes.json";

let initialized = false;

function decodeWords(byteLength: number, words: readonly number[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(byteLength));
  for (let i = 0; i < words.length; i++) {
    const w = words[i] ?? 0;
    const base = i * 4;
    for (let j = 0; j < 4 && base + j < byteLength; j++) {
      bytes[base + j] = (w >>> (j * 8)) & 0xff;
    }
  }
  return bytes;
}

function ensureWasm(): void {
  if (initialized) return;
  initSync({ module: decodeWords(wasmData.byteLength, wasmData.words) });
  initialized = true;
}

function callWasm<T>(fn: () => T): T {
  ensureWasm();
  try {
    return fn();
  } catch (err: unknown) {
    if (err instanceof Error) throw err;
    throw new Error(String(err));
  }
}

export function wasmDetectFormat(source: string): string {
  return callWasm(() => detect_format_wasm(source));
}

export function wasmConvertScript(source: string, optionsJson: string): string {
  return callWasm(() => convert_script_wasm(source, optionsJson));
}

export function wasmGenerateCode(format: string, stepsJson: string, optionsJson: string): string {
  return callWasm(() => generate_code_wasm(format, stepsJson, optionsJson));
}

export function wasmBasecaseProgram(stepsJson: string, optionsJson: string): string {
  return callWasm(() => basecase_program_wasm(stepsJson, optionsJson));
}

export function wasmBasecaseStatements(stepJson: string): string {
  return callWasm(() => basecase_statements_wasm(stepJson));
}

export function wasmCdpProgram(stepsJson: string, optionsJson: string): string {
  return callWasm(() => cdp_program_wasm(stepsJson, optionsJson));
}

export function wasmCdpStatements(stepJson: string): string {
  return callWasm(() => cdp_statements_wasm(stepJson));
}

export function wasmToReplay(stepsJson: string, optionsJson: string): string {
  return callWasm(() => to_replay_wasm(stepsJson, optionsJson));
}

export function wasmFromReplay(recordingJson: string): string {
  return callWasm(() => from_replay_wasm(recordingJson));
}

export function wasmRustStr(value: string): string {
  return callWasm(() => rust_str_wasm(value));
}

export function wasmTestIdent(raw: string, fallback: string): string {
  return callWasm(() => test_ident_wasm(raw, fallback));
}

export function wasmCommentText(value: string): string {
  return callWasm(() => comment_text_wasm(value));
}

export function wasmFnIdent(value: string): string {
  return callWasm(() => fn_ident_wasm(value));
}

export function wasmEnvName(value: string): string {
  return callWasm(() => env_name_wasm(value));
}
