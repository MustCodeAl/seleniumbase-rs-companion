import { execFile } from "node:child_process";
import * as os from "node:os";
import * as path from "node:path";

export type ProxyPresetId =
  | "none"
  | "burp"
  | "zap"
  | "mitmproxy"
  | "charles"
  | "proxyman"
  | "custom";

export type BrowserId =
  | "chrome"
  | "chromium"
  | "brave"
  | "edge"
  | "opera"
  | "vivaldi"
  | "firefox"
  | "safari";

export type VisibilityMode = "visible" | "headless";

export type McpServerProfile = "cdp" | "driver" | "sb" | "dev";

export type McpConfigTemplateClientId =
  | "raycast"
  | "cursor"
  | "claude-desktop"
  | "claude"
  | "antigravity";

export interface ExtensionPreferences {
  sbrsPath?: string;
  sbrsMcpPath?: string;
  defaultWorkspace?: string;
  defaultProxyPreset?: string;
}

export interface BrowserOption {
  id: BrowserId;
  title: string;
  supportsDevtools: boolean;
  note: string;
}

export interface ProxyPresetOption {
  id: ProxyPresetId;
  title: string;
  address?: string;
}

export const BROWSER_OPTIONS: readonly BrowserOption[] = [
  { id: "chrome", title: "Google Chrome", supportsDevtools: true, note: "Pure CDP DevTools" },
  { id: "chromium", title: "Chromium", supportsDevtools: true, note: "Pure CDP DevTools" },
  { id: "brave", title: "Brave", supportsDevtools: true, note: "Pure CDP DevTools" },
  { id: "edge", title: "Microsoft Edge", supportsDevtools: true, note: "Pure CDP DevTools" },
  { id: "opera", title: "Opera", supportsDevtools: true, note: "Pure CDP DevTools" },
  { id: "vivaldi", title: "Vivaldi", supportsDevtools: true, note: "Pure CDP DevTools" },
  { id: "firefox", title: "Firefox", supportsDevtools: true, note: "WebDriver BiDi DevTools" },
  {
    id: "safari",
    title: "Safari",
    supportsDevtools: false,
    note: "Launches via sbrs open (safaridriver; sbrs devtools does not support Safari)",
  },
];

export const PROXY_PRESETS: readonly ProxyPresetOption[] = [
  { id: "none", title: "None (Direct Connection)" },
  { id: "burp", title: "Burp Suite (127.0.0.1:8080)", address: "http://127.0.0.1:8080" },
  { id: "zap", title: "OWASP ZAP (127.0.0.1:8080)", address: "http://127.0.0.1:8080" },
  { id: "mitmproxy", title: "mitmproxy (127.0.0.1:8080)", address: "http://127.0.0.1:8080" },
  { id: "charles", title: "Charles Proxy (127.0.0.1:8888)", address: "http://127.0.0.1:8888" },
  { id: "proxyman", title: "Proxyman (127.0.0.1:9090)", address: "http://127.0.0.1:9090" },
  { id: "custom", title: "Custom Proxy Address" },
];

export const MCP_SERVER_PROFILES: readonly { id: McpServerProfile; title: string; summary: string }[] = [
  { id: "cdp", title: "CDP (Pure DevTools)", summary: "Chrome over CDP without WebDriver" },
  { id: "driver", title: "Driver (WebDriver)", summary: "Driver() toolset over WebDriver" },
  { id: "sb", title: "SB (Full WebDriver)", summary: "Full BaseCase/SB() WebDriver toolset" },
  { id: "dev", title: "Dev (No Browser)", summary: "Library, CLI, and diagnostics tools only" },
];

const DEFAULT_COMMAND_TIMEOUT_MS = 15_000;
export const TEST_RUN_TIMEOUT_MS = 300_000;
export const DEFAULT_MCP_HTTP_LISTEN = "127.0.0.1:8931";
const MAX_EXEC_BUFFER_BYTES = 10 * 1024 * 1024;

export type SbrsErrorKind = "not_found" | "timeout" | "exit_error" | "validation" | "io";

export class SbrsError extends Error {
  readonly kind: SbrsErrorKind;
  readonly title: string;
  readonly remediation: string;
  readonly command?: string;
  readonly args?: readonly string[];
  readonly exitCode?: number | null;
  readonly stdout: string;
  readonly stderr: string;

  constructor(params: {
    kind: SbrsErrorKind;
    title: string;
    message: string;
    remediation: string;
    command?: string;
    args?: readonly string[];
    exitCode?: number | null;
    stdout?: string;
    stderr?: string;
  }) {
    super(params.message);
    this.name = "SbrsError";
    this.kind = params.kind;
    this.title = params.title;
    this.remediation = params.remediation;
    this.command = params.command;
    this.args = params.args;
    this.exitCode = params.exitCode;
    this.stdout = params.stdout ?? "";
    this.stderr = params.stderr ?? "";
  }
}

export interface CommandResult {
  command: string;
  args: readonly string[];
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export interface RunCommandOptions {
  cwd?: string;
  timeoutMs?: number;
  env?: Record<string, string>;
  allowNonZeroExit?: boolean;
}

const ANSI_ESCAPE_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`, "g");
const PLUGIN_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const PROXY_HOSTPORT_RE = /^[A-Za-z0-9._:[\]-]+:[0-9]{1,5}$/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

export function stripAnsi(input: string): string {
  return input.replace(ANSI_ESCAPE_RE, "");
}

function expandHomePath(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (trimmed === "~") {
    return os.homedir();
  }
  if (trimmed.startsWith("~/") || trimmed.startsWith("~\\")) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

export function resolveBinaryPaths(prefs: ExtensionPreferences): {
  sbrsBin: string;
  sbrsMcpBin: string;
} {
  const sbrsBin = prefs.sbrsPath?.trim() ? expandHomePath(prefs.sbrsPath) : "sbrs";
  if (prefs.sbrsMcpPath?.trim()) {
    return { sbrsBin, sbrsMcpBin: expandHomePath(prefs.sbrsMcpPath) };
  }
  if (sbrsBin !== "sbrs" && path.isAbsolute(sbrsBin)) {
    const ext = path.extname(sbrsBin);
    return {
      sbrsBin,
      sbrsMcpBin: path.join(path.dirname(sbrsBin), `sbrs-mcp${ext}`),
    };
  }
  return { sbrsBin, sbrsMcpBin: "sbrs-mcp" };
}

export function resolveWorkspaceDirectory(rawWorkspace: string | undefined): string {
  if (!rawWorkspace || rawWorkspace.trim().length === 0) {
    return os.homedir();
  }
  return expandHomePath(rawWorkspace);
}

/**
 * Raycast GUI processes on macOS often inherit a minimal PATH without Homebrew, Cargo, or mise.
 * Extending PATH keeps default `sbrs` and `sbrs-mcp` lookups reliable without shell invocation.
 */
export function buildChildEnv(extra?: Record<string, string>): NodeJS.ProcessEnv {
  const home = os.homedir();
  const sep = path.delimiter;
  const currentPath = process.env.PATH ?? "";
  const existingSegments = new Set(currentPath.split(sep).filter(Boolean));
  const standardDirs =
    process.platform === "win32"
      ? [path.join(home, ".cargo", "bin")]
      : [
          "/opt/homebrew/bin",
          "/usr/local/bin",
          path.join(home, ".local", "share", "mise", "shims"),
          path.join(home, ".cargo", "bin"),
          path.join(home, ".local", "bin"),
          "/usr/bin",
          "/bin",
        ];

  const merged = [...existingSegments];
  for (const dir of standardDirs) {
    if (!existingSegments.has(dir)) {
      merged.push(dir);
    }
  }

  return {
    ...process.env,
    PATH: merged.join(sep),
    NO_COLOR: "1",
    CLICOLOR: "0",
    ...extra,
  };
}

export function validateBinaryPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid binary path",
      message: "Binary path must be non-empty and contain no control characters.",
      remediation: "Set a valid sbrs or sbrs-mcp executable path in extension preferences.",
    });
  }
  return expandHomePath(trimmed);
}

export function validateOptionalUrl(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    return undefined;
  }
  if (CONTROL_CHAR_RE.test(trimmed) || /\s/.test(trimmed)) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid URL",
      message: "URL cannot contain spaces or control characters.",
      remediation: "Provide a complete URL such as https://example.com.",
    });
  }
  const candidate = trimmed.includes("://") || trimmed.startsWith("about:") ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid URL",
      message: `Could not parse URL: ${trimmed}`,
      remediation: "Enter a valid http, https, about, or file URL.",
    });
  }
  const allowedProtocols = new Set(["http:", "https:", "about:", "file:"]);
  if (!allowedProtocols.has(parsed.protocol)) {
    throw new SbrsError({
      kind: "validation",
      title: "Unsupported URL scheme",
      message: `Scheme ${parsed.protocol} is not allowed.`,
      remediation: "Use http://, https://, about:, or file:// URLs only.",
    });
  }
  return parsed.toString();
}

export function validatePort(raw: string): number {
  const trimmed = raw.trim();
  if (!/^[0-9]{1,5}$/.test(trimmed)) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid DevTools port",
      message: `Port "${trimmed}" must be an integer between 0 and 65535.`,
      remediation: "Use 9222 for the default DevTools port or 0 to assign a free port.",
    });
  }
  const port = Number.parseInt(trimmed, 10);
  if (port < 0 || port > 65535) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid DevTools port",
      message: `Port ${port} is out of range (0 to 65535).`,
      remediation: "Enter a port between 0 and 65535.",
    });
  }
  return port;
}

export function resolveProxyAddress(preset: ProxyPresetId, customProxy?: string): string | undefined {
  if (preset === "none") {
    return undefined;
  }
  if (preset !== "custom") {
    const found = PROXY_PRESETS.find((item) => item.id === preset);
    return found?.address;
  }
  const trimmed = customProxy?.trim() ?? "";
  if (!trimmed) {
    throw new SbrsError({
      kind: "validation",
      title: "Custom proxy address required",
      message: "Custom proxy preset was selected without an address.",
      remediation: "Enter host:port (for example 127.0.0.1:8080) or scheme://host:port.",
    });
  }
  if (CONTROL_CHAR_RE.test(trimmed) || /\s/.test(trimmed) || /[;|&`$<>]/.test(trimmed)) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid proxy address",
      message: "Proxy address contains disallowed characters.",
      remediation: "Use host:port or http://host:port / socks5://host:port.",
    });
  }
  if (trimmed.includes("://")) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new SbrsError({
        kind: "validation",
        title: "Invalid proxy URL",
        message: `Could not parse proxy URL: ${trimmed}`,
        remediation: "Use http://127.0.0.1:8080 or socks5://127.0.0.1:9050.",
      });
    }
    const allowed = new Set(["http:", "https:", "socks5:", "socks5h:", "socks4:"]);
    if (!allowed.has(parsed.protocol) || !parsed.hostname) {
      throw new SbrsError({
        kind: "validation",
        title: "Unsupported proxy protocol",
        message: `Proxy protocol ${parsed.protocol} is not supported.`,
        remediation: "Use http://, https://, socks4://, socks5://, or socks5h://.",
      });
    }
    return trimmed;
  }
  if (!PROXY_HOSTPORT_RE.test(trimmed)) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid proxy address",
      message: `Proxy "${trimmed}" must match host:port or scheme://host:port.`,
      remediation: "Example: 127.0.0.1:8080 or http://127.0.0.1:8080.",
    });
  }
  return trimmed;
}

export function validatePluginName(name: string): string {
  const trimmed = name.trim();
  if (!PLUGIN_NAME_RE.test(trimmed)) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid plugin name",
      message: `Plugin name "${trimmed}" is not valid.`,
      remediation: "Use lowercase letters, digits, hyphens, or underscores starting with an alphanumeric character.",
    });
  }
  return trimmed;
}

export function validateTestFilter(filter: string): string {
  const trimmed = filter.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed) || trimmed.startsWith("-")) {
    throw new SbrsError({
      kind: "validation",
      title: "Invalid test filter",
      message: "Test filter must be non-empty, contain no control characters, and not start with '-'.",
      remediation: "Enter a Rust test name or substring filter.",
    });
  }
  return trimmed;
}

export function formatCommandPreview(binary: string, args: readonly string[]): string {
  const parts = [binary, ...args].map((part) => {
    if (/^[A-Za-z0-9_./:=+-]+$/.test(part)) {
      return part;
    }
    return JSON.stringify(part);
  });
  return parts.join(" ");
}

export function runBinary(
  binary: string,
  args: readonly string[],
  options: RunCommandOptions = {},
): Promise<CommandResult> {
  const validatedBinary = validateBinaryPath(binary);
  const timeoutMs = options.timeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    execFile(
      validatedBinary,
      [...args],
      {
        cwd: options.cwd,
        env: buildChildEnv(options.env),
        timeout: timeoutMs,
        maxBuffer: MAX_EXEC_BUFFER_BYTES,
        windowsHide: true,
      },
      (error, stdoutRaw, stderrRaw) => {
        const stdout = stripAnsi(String(stdoutRaw ?? ""));
        const stderr = stripAnsi(String(stderrRaw ?? ""));
        const durationMs = Date.now() - startedAt;

        if (!error) {
          resolve({
            command: validatedBinary,
            args,
            stdout,
            stderr,
            exitCode: 0,
            durationMs,
          });
          return;
        }

        const errWithCode = error as NodeJS.ErrnoException & {
          killed?: boolean;
          signal?: NodeJS.Signals | null;
          code?: string | number;
        };

        if (errWithCode.code === "ENOENT") {
          reject(
            new SbrsError({
              kind: "not_found",
              title: `Executable not found: ${validatedBinary}`,
              message: `Could not locate "${validatedBinary}".`,
              remediation:
                "Install seleniumbase-rs CLI (sbrs / sbrs-mcp) or set the absolute binary path in Raycast Extension Preferences.",
              command: validatedBinary,
              args,
              stdout,
              stderr,
            }),
          );
          return;
        }

        if (errWithCode.killed && errWithCode.signal === "SIGTERM") {
          reject(
            new SbrsError({
              kind: "timeout",
              title: "Command timed out",
              message: `${path.basename(validatedBinary)} exceeded the ${Math.round(timeoutMs / 1000)}s timeout.`,
              remediation: "Check if a browser prompt or long test run is blocking completion.",
              command: validatedBinary,
              args,
              exitCode: null,
              stdout,
              stderr,
            }),
          );
          return;
        }

        const exitCode = typeof errWithCode.code === "number" ? errWithCode.code : 1;
        if (options.allowNonZeroExit) {
          resolve({
            command: validatedBinary,
            args,
            stdout,
            stderr,
            exitCode,
            durationMs,
          });
          return;
        }

        const detail = firstDiagnosticLine(stderr) || firstDiagnosticLine(stdout) || error.message;
        reject(
          new SbrsError({
            kind: "exit_error",
            title: `${path.basename(validatedBinary)} exited with status ${exitCode}`,
            message: detail,
            remediation: "Inspect the error details or verify binary flags and workspace configuration.",
            command: validatedBinary,
            args,
            exitCode,
            stdout,
            stderr,
          }),
        );
      },
    );
  });
}

export function firstDiagnosticLine(text: string): string {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed) {
      return trimmed;
    }
  }
  return "";
}
