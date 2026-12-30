// One entry point for every export format, backed by the Rust+WASM engine (`crates/converter`).

import type { Step } from "../steps.ts";
import {
  wasmBasecaseProgram,
  wasmBasecaseStatements,
  wasmCdpProgram,
  wasmCdpStatements,
  wasmFromReplay,
  wasmGenerateCode,
  wasmToReplay,
} from "../wasm/loader.ts";

/** How a program starts: a `#[tokio::test]` function, or `#[tokio::main]`. */
export type Entry = "test" | "main";

/** What the program generators take besides the steps. */
export interface ProgramOptions {
  entry?: Entry | undefined;
  name?: string | undefined;
}

/** The size of the window a recording was made in. */
export interface Viewport {
  width: number;
  height: number;
}

/** One step of a DevTools Recorder user flow; `type` says which fields it has. */
export interface ReplayStep {
  type: string;
  [field: string]: unknown;
}

/** A DevTools Recorder user flow. */
export interface ReplayRecording {
  title: string;
  steps: ReplayStep[];
}

/** What `toReplay` takes besides the steps. */
export interface ReplayOptions {
  title?: string | undefined;
  viewport?: Viewport | undefined;
}

/** The statements of one `sb_cdp` step, without indentation, and the `sb_cdp` names they use. */
export interface CdpStatements {
  lines: string[];
  imports: string[];
}

/** The statements of one `BaseCase` step, without indentation. */
export interface BasecaseStatements {
  lines: string[];
}

/** A generated file: what `generate` returns and the recorder exports. */
export interface ExportedFile {
  filename: string;
  mime: string;
  text: string;
}

export type ExportFormat = "cdp" | "basecase" | "devtools";

export interface FormatSpec {
  id: ExportFormat;
  label: string;
  extension: string;
  mime: string;
}

/** The export formats, in the order a person sees them. */
export const FORMATS: readonly FormatSpec[] = [
  { id: "cdp", label: "seleniumbase-rs pure CDP (Rust)", extension: "rs", mime: "text/x-rust" },
  { id: "basecase", label: "seleniumbase-rs BaseCase (Rust)", extension: "rs", mime: "text/x-rust" },
  { id: "devtools", label: "Chrome DevTools Recorder (JSON)", extension: "json", mime: "application/json" },
];

/** Whether `value` names an export format. */
export function isExportFormat(value: unknown): value is ExportFormat {
  return FORMATS.some((f) => f.id === value);
}

/** What `generate` takes besides the steps. */
export interface GenerateOptions {
  name?: string | undefined;
  entry?: Entry | undefined;
  viewport?: Viewport | undefined;
}

/** Export `steps` in a format via the Rust+WASM engine. */
export function generate(format: ExportFormat, steps: Step[], options: GenerateOptions = {}): ExportedFile {
  const raw = wasmGenerateCode(String(format), JSON.stringify(steps), JSON.stringify(options));
  return JSON.parse(raw) as ExportedFile;
}

/** Unindented `BaseCase` Rust statements for a single step. */
export function basecaseStatements(step: Step): BasecaseStatements {
  return JSON.parse(wasmBasecaseStatements(JSON.stringify(step))) as BasecaseStatements;
}

/** Full `BaseCase` Rust program for `steps`. */
export function basecaseProgram(steps: Step[], options: ProgramOptions = {}): string {
  return wasmBasecaseProgram(JSON.stringify(steps), JSON.stringify(options));
}

/** Unindented `sb_cdp` Rust statements and required imports for a single step. */
export function cdpStatements(step: Step): CdpStatements {
  return JSON.parse(wasmCdpStatements(JSON.stringify(step))) as CdpStatements;
}

/** Full `sb_cdp` Rust program for `steps`. */
export function cdpProgram(steps: Step[], options: ProgramOptions = {}): string {
  return wasmCdpProgram(JSON.stringify(steps), JSON.stringify(options));
}

/** A recording as a Chrome DevTools Recorder (`@puppeteer/replay`) user flow. */
export function toReplay(steps: Step[], options: ReplayOptions = {}): ReplayRecording {
  return JSON.parse(wasmToReplay(JSON.stringify(steps), JSON.stringify(options))) as ReplayRecording;
}

/** The steps of a Chrome DevTools Recorder (`@puppeteer/replay`) user flow. */
export function fromReplay(recording: unknown): Step[] {
  const serialized = JSON.stringify(recording);
  if (serialized === undefined) return [];
  return JSON.parse(wasmFromReplay(serialized)) as Step[];
}
