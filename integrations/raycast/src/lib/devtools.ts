import { spawn } from "node:child_process";
import {
  type BrowserId,
  type ProxyPresetId,
  SbrsError,
  type VisibilityMode,
  buildChildEnv,
  firstDiagnosticLine,
  resolveProxyAddress,
  stripAnsi,
  validateBinaryPath,
  validateOptionalUrl,
  validatePort,
} from "./sbrs.ts";

export interface DevtoolsLaunchOptions {
  browser: BrowserId;
  url?: string;
  proxyPreset: ProxyPresetId;
  customProxy?: string;
  visibility: VisibilityMode;
  port: string;
}

export interface DevtoolsLaunchResult {
  pid: number;
  command: string;
  args: readonly string[];
  mode: "devtools" | "open";
  httpEndpoint?: string;
  wsEndpoint?: string;
  browserName?: string;
  rawOutput: string;
}

export function buildDevtoolsCommand(options: DevtoolsLaunchOptions): {
  args: string[];
  mode: "devtools" | "open";
} {
  const validatedUrl = validateOptionalUrl(options.url);
  const proxy = resolveProxyAddress(options.proxyPreset, options.customProxy);

  const sharedFlags: string[] = ["--browser", options.browser];
  sharedFlags.push(options.visibility === "headless" ? "--headless" : "--headed");
  if (proxy) {
    sharedFlags.push("--proxy", proxy);
  }

  if (options.browser === "safari") {
    return {
      mode: "open",
      args: [...sharedFlags, "open", validatedUrl ?? "about:blank"],
    };
  }

  const port = validatePort(options.port);
  if (validatedUrl) {
    sharedFlags.push("--start-page", validatedUrl);
  }
  return {
    mode: "devtools",
    args: [...sharedFlags, "devtools", "--port", String(port), "--json"],
  };
}

export function parseDevtoolsJsonLine(line: string): {
  httpEndpoint?: string;
  wsEndpoint?: string;
  browserName?: string;
} | undefined {
  const clean = stripAnsi(line).trim();
  if (!clean.startsWith("{")) {
    return undefined;
  }
  const parsed = JSON.parse(clean) as Record<string, unknown>;
  const httpEndpoint =
    typeof parsed.http_endpoint === "string"
      ? parsed.http_endpoint
      : typeof parsed.http_url === "string"
        ? parsed.http_url
        : typeof parsed.url === "string"
          ? parsed.url
          : undefined;
  const wsEndpoint =
    typeof parsed.ws_endpoint === "string"
      ? parsed.ws_endpoint
      : typeof parsed.websocket_url === "string"
        ? parsed.websocket_url
        : typeof parsed.ws_url === "string"
          ? parsed.ws_url
          : typeof parsed.browser_ws_url === "string"
            ? parsed.browser_ws_url
            : undefined;
  const browserName = typeof parsed.browser === "string" ? parsed.browser : undefined;
  return { httpEndpoint, wsEndpoint, browserName };
}

export function launchDevtoolsSession(
  sbrsBin: string,
  options: DevtoolsLaunchOptions,
  cwd?: string,
): Promise<DevtoolsLaunchResult> {
  const validatedBinary = validateBinaryPath(sbrsBin);
  const { args, mode } = buildDevtoolsCommand(options);

  return new Promise((resolve, reject) => {
    const child = spawn(validatedBinary, args, {
      cwd,
      env: buildChildEnv(),
      detached: true,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: false,
    });

    let settled = false;
    let stdoutBuf = "";
    let stderrBuf = "";

    const finish = (result: DevtoolsLaunchResult): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      child.stdout?.removeAllListeners();
      child.stderr?.removeAllListeners();
      child.stdout?.destroy();
      child.stderr?.destroy();
      child.unref();
      resolve(result);
    };

    const fail = (err: SbrsError): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      reject(err);
    };

    const tryParseDevtoolsJson = (): void => {
      const newlineIdx = stdoutBuf.indexOf("\n");
      if (newlineIdx === -1) {
        return;
      }
      const line = stripAnsi(stdoutBuf.slice(0, newlineIdx)).trim();
      if (!line.startsWith("{")) {
        return;
      }
      try {
        const parsed = parseDevtoolsJsonLine(line);
        if (!parsed) {
          return;
        }
        finish({
          pid: child.pid ?? 0,
          command: validatedBinary,
          args,
          mode,
          httpEndpoint: parsed.httpEndpoint,
          wsEndpoint: parsed.wsEndpoint,
          browserName: parsed.browserName,
          rawOutput: line,
        });
      } catch {
        // Wait for complete output or timeout if stdout is plain text.
      }
    };

    child.stdout?.on("data", (chunk: Buffer) => {
      stdoutBuf += chunk.toString("utf8");
      if (mode === "devtools") {
        tryParseDevtoolsJson();
      }
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      stderrBuf += chunk.toString("utf8");
    });

    child.once("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") {
        fail(
          new SbrsError({
            kind: "not_found",
            title: `Executable not found: ${validatedBinary}`,
            message: `Could not launch "${validatedBinary}".`,
            remediation: "Set the absolute path to sbrs in Raycast Extension Preferences.",
            command: validatedBinary,
            args,
          }),
        );
        return;
      }
      fail(
        new SbrsError({
          kind: "io",
          title: "Failed to start browser session",
          message: err.message,
          remediation: "Verify executable permissions and browser installation.",
          command: validatedBinary,
          args,
        }),
      );
    });

    child.once("exit", (code) => {
      if (settled) {
        return;
      }
      if (code === 0) {
        finish({
          pid: child.pid ?? 0,
          command: validatedBinary,
          args,
          mode,
          rawOutput: stripAnsi(stdoutBuf).trim(),
        });
        return;
      }
      const cleanErr = stripAnsi(stderrBuf).trim();
      const cleanOut = stripAnsi(stdoutBuf).trim();
      fail(
        new SbrsError({
          kind: "exit_error",
          title: `sbrs exited with status ${code ?? 1}`,
          message: firstDiagnosticLine(cleanErr) || firstDiagnosticLine(cleanOut) || "Browser failed to launch.",
          remediation: "Check that the selected browser is installed and the DevTools port is free.",
          command: validatedBinary,
          args,
          exitCode: code,
          stdout: cleanOut,
          stderr: cleanErr,
        }),
      );
    });

    const timer = setTimeout(() => {
      finish({
        pid: child.pid ?? 0,
        command: validatedBinary,
        args,
        mode,
        rawOutput: stripAnsi(stdoutBuf).trim(),
      });
    }, mode === "devtools" ? 4_000 : 1_500);
  });
}
