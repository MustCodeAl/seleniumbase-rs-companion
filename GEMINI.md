# GEMINI.md

Primary repository instructions for Antigravity (`seleniumbase-rs-companion`, Bun + TypeScript, Rust `1.101` E2E harness, `MIT OR Apache-2.0`).

## Architecture

Browser extensions (Chrome/Edge/Firefox/Safari), Raycast integration (`integrations/raycast/`), IDE helpers, and standalone Rust E2E browser test harness (`e2e/`).

## Workflow

- **Mise tasks first**: Check `mise tasks ls` / `mise.toml` and run `rtk mise run <task>` (`mise run gate`, `mise run unsloppy-changed`, `mise run unsloppy-gate`) instead of raw script invocations. Register any new reusable project script under `scripts/` or `tools/` in `mise.toml`.
- **Tests**: Run `bun test` / `bun run typecheck` / `bun run lint` for TypeScript, and `rtk cargo nextest run` for `e2e/` Rust tests.
- **Tool priority**: Use TokenSave MCP (`tokensave_read`, `tokensave_search_batch`, `tokensave_multi_str_replace`) over whole-file reads or shell search.
- **Hygiene**: Keep strict extension CSP (no `eval`, no remote code), pass `unsloppy check --changed --strict`.
- **Git**: Single-concern conventional commits without AI trailers. Never stage `.unsloppy/` or force-push.
