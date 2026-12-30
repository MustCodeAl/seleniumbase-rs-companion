// In-browser converter entry point backed by the Rust+WASM engine (`crates/converter`).
// Auto-detects or parses Selenium IDE, Playwright, Puppeteer / DevTools Recorder JSON,
// and Python SeleniumBase scripts into Step[] and BaseCase, sb_cdp, or Replay output.

import { wasmConvertScript, wasmDetectFormat } from "../wasm/loader.ts";
import type { ConvertOptions, ConvertResult, DetectedFormat } from "./types.ts";

export {
  SOURCE_FORMATS,
  TARGET_FORMATS,
  isSourceFormat,
  isTargetFormat,
  type ConvertOptions,
  type ConvertResult,
  type DetectedFormat,
  type ParsedScript,
  type SourceFormat,
  type TargetFormat,
} from "./types.ts";

/** Infers the source script format from JSON shape or framework API markers. */
export function detectFormat(source: string): DetectedFormat {
  return wasmDetectFormat(String(source)) as DetectedFormat;
}

/** Converts a user-provided test script into Steps, warnings, and Rust/Replay output. */
export function convertScript(source: string, options: ConvertOptions = {}): ConvertResult {
  if (typeof source !== "string" || source.trim() === "") {
    throw new Error("Paste a test script or load a file before converting.");
  }
  const raw = wasmConvertScript(source, JSON.stringify(options));
  return JSON.parse(raw) as ConvertResult;
}
