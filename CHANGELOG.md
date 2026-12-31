# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.2.1] - 2026-12-31

### Changed

- **Sync with `seleniumbase-rs` `v0.20.0` & `seleniumbase-rs-stealth` `v0.20.0`**: Updated `e2e/Cargo.toml` pins to `v0.20.0`, added Apache-2.0 alongside MIT (`LICENSE-MIT`, `LICENSE-APACHE`), and added `GEMINI.md`.

## [0.2.0] - 2026-12-29

### Added

- **Unified Rust+WASM Converter & Codegen Engine (`src/shared/wasm/`, `src/shared/converter/index.ts`, `src/shared/codegen/index.ts`, `src/manifest/base.json`)**: Powered in-browser script conversion (Selenium IDE `.side`, Playwright JS/TS, Puppeteer / Chrome DevTools Recorder JSON, and Python SeleniumBase) and Rust code generation (`BaseCase`, pure CDP `sb_cdp`, and DevTools Replay JSON) directly via `converter_wasm_bg.wasm` compiled from `seleniumbase-rs-converter`, instantiated synchronously through `initSync` (`src/shared/wasm/loader.ts`) with zero network calls under strict Manifest V3 `'wasm-unsafe-eval'` CSP.
- **Unified Selector Engine Parity (`src/shared/selector/selector-core.js`, `src/shared/selectors.ts`, `tests/codegen/selectors.test.ts`)**: Shared `selector-core.js` with `seleniumbase-rs/src/foundation/js_code/selector_core.js` and added an automated byte-identical parity test covering Playwright/automation test attributes (`data-pw`, `data-automation-id`) and framework-generated CSS/ID token detection.

### Fixed

- **MV3 Service-Worker Stream Persistence (`src/inspector/background.ts`, `tests/extension-perf.test.ts`)**: Persisted active streaming tabs (`inspector.stream.active`) and ring-buffered events (`inspector.stream.buffers`) to `chrome.storage.session` with serialized lazy hydration so active BiDi/CDP streams and buffered events survive Manifest V3 service-worker restarts without waking storage on cold inactive tab close events.
- **Live Bridge native timeout cleanup & disconnect state sync (`src/bridge/service.ts`)**: Closed live handles in `sendSteps()`'s error path so timed-out native messaging replies never desync subsequent requests, and reset `status` to `"disconnected"` (clearing `serverInfo`, persisting state, and broadcasting changes) on unexpected WebSocket close, native port disconnect, and endpoint config (`url`/`transport`/`nativeHost`) updates.
- **DevTools Recorder Promise `eval` unpacking & selector fallback resilience (`src/devtools-recorder/devtools.ts`, `tests/devtools-replay.test.ts`)**: Unpacked `[result, exceptionInfo]` tuples returned by Promise-based `devtools.inspectedWindow.eval` implementations, and guarded each candidate selector branch in `findElementExpr()` with `try`/`catch` so one malformed CSS/XPath selector falls through to remaining candidates.

### Changed

- **Zero-cycle architecture, deduplication & `unsloppy` `100/100` hygiene (`src/shared/browser/`, `src/ui/`, `integrations/raycast/`)**: Removed all 10 duplicate TypeScript converter/codegen files (`src/shared/converter/{common,detect,playwright,puppeteer,python-sb,selenium-ide}.ts` and `src/shared/codegen/{basecase,cdp,common,replay}.ts`) and the thin `src/shared/escape.ts` wrapper, moved `streamer.ts` into `src/shared/browser/streamer.ts` with `prefs.ts` for zero-cycle module layering, modularized `integrations/raycast/src/lib/` (`devtools.ts`, `mcp.ts`, `plugins.ts`, `workspace.ts`), upgraded button contrast in `src/ui/panel.css` to WCAG AA, and eliminated all voided promises and oversized functions (`unsloppy` `100/100`, `0 errors / 0 warnings`).
- **Sync with `seleniumbase-rs` `v0.19.0` and `seleniumbase-rs-stealth` `v0.19.0` (`package.json`, `e2e/Cargo.toml`, `e2e/src/scratch.rs`, `integrations/antigravity/plugin.json`, `README.md`, `e2e/README.md`, `context7.json`, `src/shared/fingerprint/fingerprint-file.ts`)**: Bumped companion extension version to `0.2.0` (manifest versions generated from `package.json`), updated `e2e`, scratch crate (`rust-version = "1.101"`), Antigravity plugin version, Fingerprint API v2 reader diagnostics (including Safari UA detection and v0.19 `Fields`), and documentation pins to `v0.19.0`.
- **Refresh supply-chain, CI, shell hygiene, and dependency automation (`e2e/deny.toml`, `e2e/firefox/check.sh`, `renovate.json`, `mise.toml`, `.gitlab-ci.yml`)**: Added `BSL-1.0` and tightened wildcard bans in `e2e/deny.toml`, formatted `e2e/firefox/check.sh` for strict `check-agent-sh` compliance, added weekly `renovate.json`, switched `mise` `raycast:test` commands to Bun, and updated GitLab CI pins to `mise` `v2026.12.21`, `mbx` `v2.6.1`, `mold` linker on Linux `mbx` jobs, and `unsloppy` `v0.10.1` (`unsloppy-cli`).

## [0.1.3] - 2026-12-26

### Added

- **External IDE, Editor & Raycast Integrations (`integrations/`)**: Moved the Antigravity (`integrations/antigravity/`), JetBrains / RustRover (`integrations/jetbrains/`), Neovim (`integrations/neovim/` with `lua/sbrs.lua` and `mcphub-servers.json`), VS Code (`integrations/vscode/`), Zed (`integrations/zed/`), and Raycast TypeScript extension (`integrations/raycast/`) from core `seleniumbase-rs` into `seleniumbase-rs-companion` so companion editor and launcher tooling ships alongside the browser extensions.

### Changed

- **Sync documentation and `context7.json`**: Updated `README.md`, `package.json`, `mise.toml`, and `context7.json` to document `integrations/` alongside the Manifest V3 browser extension, Bridge, and Converter features.

## [0.1.2] - 2026-12-24

### Added

- **Live Bridge (`src/bridge/`)**: Added HTTP JSON, WebSocket, and optional Chrome `nativeMessaging` bridge with loopback-first URL validation (`src/shared/bridge.ts`), persistent `chrome.storage.local` config, `bridge/*` background handlers (`bridge/status`, `bridge/config`, `bridge/connect`, `bridge/disconnect`, `bridge/ping`, `bridge/send-steps`), and the **Bridge** panel tab.
- **In-Browser Script Converter (`src/converter/`, `src/shared/converter/`)**: Added format auto-detection and parsers for Selenium IDE (`.side`), Playwright (JS/TS), Puppeteer / Chrome DevTools Recorder JSON, and Python SeleniumBase (`BaseCase` and `sb.cdp`), extended `StepType` and `codegen/` with assertions, waits, sleeps, screenshots, and script evaluation, added `converter/convert`, and enabled the **Convert** panel tab.

### Changed

- **Sync with `seleniumbase-rs` `v0.18.0` and `seleniumbase-rs-stealth` `v0.18.0` (`package.json`, `e2e/Cargo.toml`, `e2e/src/scratch.rs`, `e2e/README.md`, `README.md`, `context7.json`)**: Bumped companion extension version to `0.1.2` and updated `e2e`, scratch crate, and docs dependency pins to `v0.18.0`.
- **Migrate static verification to `unsloppy` `v0.6.0` (`unsloppy.toml`, `mise.toml`, `.gitlab-ci.yml`, `.gitignore`)**: Replaced standalone `deslop` / `cargo-deslopfy` config (`e2e/deslopfy.toml`), mise tasks, and GitLab CI job with `unsloppy` `v0.6.0`.

## [0.1.1] - 2026-12-15

### Changed

- **Inspector & `pagearena` performance (`src/inspector/content.ts`, `src/shared/browser/pagearena.ts`)**: Throttled pointer-move element picking with `requestAnimationFrame` + `hovered` short-circuiting and a per-session `WeakMap` cache; hoisted a shared `TextEncoder`, replaced `Array.from(childNodes).map(...)` with direct sibling traversal, and removed O(N²) `<li>` indexing inside lists.
- **Recorder background storage & preview (`src/recorder/background.ts`, `src/ui/views/record.ts`)**: Added a write-through in-memory state cache, batched `storage.local` reads into a single IPC call, avoided waking `storage.local` on `tabs.onUpdated`/`tabs.onRemoved` when recording is inactive, and computed code previews locally without duplicate IPC round-trips.
- **Stream view lifecycle & DOM updates (`src/ui/panel.ts`, `src/ui/views/stream.ts`, `src/inspector/background.ts`)**: Started in-page stream monitoring lazily on Stream tab `show()` (stopping on `hide()`/`pagehide`), guarded `STREAM_EMIT` against inactive tabs, cleaned up `streamBuffers` on `tabs.onRemoved`, wrapped `console.error` serialization in `try/catch`, kept the filter toolbar mounted, and batched incremental row appends via `requestAnimationFrame`.
- **Selector generation & fingerprint probe (`src/shared/selectors.ts`, `src/inspector/probe.ts`)**: Evaluated `roleNameXPath`/`countXPath` before `countRoleName`, deduplicated CSS uniqueness `querySelectorAll` passes, parallelized `probePage` async checks via `Promise.all`, bounded inline `<script>` scanning to the first 50 elements, and reused a single `Object.getOwnPropertyNames(window)` scan.

### Previous Unreleased Notes

### Changed

- The e2e crate and its scratch crate track seleniumbase-rs `main` (the lockfile holds the commit) instead of tag `v0.8.0`.
- Extension storage is read with `stored` (it was `get`).
- `launch` returns `Result` instead of panicking. `Server`, `Scratch` and `Ext` implement `Debug`; `Ext` omits the page.
- `Server::start`, `Scratch::new`, `Scratch::add_test`, `Scratch::cargo`, and `Ext::open`, `call`, `ok`, `tab_id_for`, `snapshot`, `recorder` and `run_script` return `Result` instead of panicking.
- The source is strict TypeScript (`src/`, `scripts/`, `tests/`), bundled by Bun into the same `dist/` layout.
  `bun run typecheck` and `bun run lint` check it; `any` needs a `// any: <why>` comment.
- The exports are written for seleniumbase-rs 0.7.0: a pure CDP program starts with `use seleniumbase_rs::tokio;`
  and a BaseCase program with `use seleniumbase_rs::{tokio, BaseCase, BrowserConfig};`, before `#[tokio::main]` or
  `#[tokio::test]`. A pure CDP test types into a field with `type_text` alone (it empties the field first, so the
  `clear()` before it is gone), and the e2e crate compiles the exports against tag `v0.7.0`.
- The e2e crate's scratch crate, where the exports are compiled and run, depends on seleniumbase-rs alone (no
  `tokio` line), which proves the `use seleniumbase_rs::tokio;` import; its browser checks read the Chrome major
  version from the user agent instead of expecting Chrome 155.
- The Page tab's JSON is the 0.7.0 `Fingerprint` (fingerprint API v2): one object each for the screen, the WebGL
  strings and the device counts. Every setting the page answers is its plain value and one it cannot tell is left
  out; `languages` is now `navigator.languages` (`en-US,en`) and `accept_languages` carries the weights; the device
  counts are written only when all three are known; `client_hints` is `"off"` on a secure page of a browser with no
  `navigator.userAgentData`.

### Added

- Page tab: **Capture again**, **Export** (`fingerprint-<host>-<date>.json`, an `<a download>` Blob, no new
  permission) and **Import**, which checks a `.json` file as fingerprint API v2 (the flat 0.4 shape is refused, naming
  the field) and compares it with the page: setting, file value, page value, and match, differs or not observable.
  `tests/golden/fingerprints` pins the JSON written for three recorded probes and holds the accepted and refused
  cases that the e2e crate also reads with seleniumbase-rs 0.7.0.

- One Manifest V3 source tree built by `scripts/build.ts` into `dist/chrome` (Chrome, Edge) and `dist/firefox`,
  with a zip of each.
- Recorder: clicks, double clicks, typing, selects, checkboxes, key presses, file inputs (names only) and
  optional scrolls; edit, reorder and delete steps; export as a seleniumbase-rs pure CDP test, a BaseCase test
  or a Chrome DevTools Recorder JSON file.
- Inspector: an element picker with selectors and their match counts, calls for both engines, and a
  "what this page sees" report that copies as `Fingerprint`-shaped JSON.
- Chrome DevTools Recorder export plugin ("seleniumbase-rs (pure CDP)" and "(BaseCase)").
- Selector generation that prefers test ids, ids, names, aria labels, role plus name and short stable CSS, checks
  every candidate for uniqueness, and never uses generated-looking classes or ids.
- Placeholders for the live bridge (`src/bridge`) and the in-browser converter (`src/converter`).
