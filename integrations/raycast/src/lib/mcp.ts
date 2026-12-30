import { spawn } from "node:child_process";
import * as http from "node:http";
import {
  DEFAULT_MCP_HTTP_LISTEN,
  type McpConfigTemplateClientId,
  type McpServerProfile,
  SbrsError,
  buildChildEnv,
  firstDiagnosticLine,
  stripAnsi,
  validateBinaryPath,
} from "./sbrs.ts";

export interface McpClientStatus {
  id: string;
  title: string;
  configPath?: string;
  configFound: boolean;
  projectPath?: string;
  projectFound: boolean;
  program?: string;
  writes: string;
  registered: string;
  docsUrl: string;
}

export interface McpHttpProbe {
  listenAddr: string;
  endpointUrl: string;
  reachable: boolean;
  statusCode?: number;
  detail: string;
}

export function parseMcpClientsOutput(stdout: string): McpClientStatus[] {
  const clients: McpClientStatus[] = [];
  let current: McpClientStatus | undefined;

  for (const rawLine of stdout.split(/\r?\n/)) {
    if (!rawLine.trim()) {
      continue;
    }
    if (!rawLine.startsWith(" ")) {
      const match = /^(\S+)\s{2,}(.+)$/.exec(rawLine.trim());
      if (match?.[1] && match[2]) {
        current = {
          id: match[1],
          title: match[2].trim(),
          configFound: false,
          projectFound: false,
          writes: "",
          registered: "",
          docsUrl: "",
        };
        clients.push(current);
      }
      continue;
    }
    if (!current) {
      continue;
    }
    const fieldMatch = /^\s{2}(\w+)\s+(.+)$/.exec(rawLine);
    if (!fieldMatch?.[1] || !fieldMatch[2]) {
      continue;
    }
    const [, key, value] = fieldMatch;
    const trimmedVal = value.trim();
    if (key === "config") {
      if (trimmedVal !== "not supported on this system") {
        current.configFound = trimmedVal.endsWith("(found)");
        current.configPath = trimmedVal.replace(/\s+\((found|not found)\)$/, "");
      }
    } else if (key === "project") {
      if (trimmedVal !== "none") {
        current.projectFound = trimmedVal.endsWith("(found)");
        current.projectPath = trimmedVal.replace(/\s+\((found|not found)\)$/, "");
      }
    } else if (key === "program") {
      current.program = trimmedVal;
    } else if (key === "writes") {
      current.writes = trimmedVal;
    } else if (key === "registered") {
      current.registered = trimmedVal;
    } else if (key === "docs") {
      current.docsUrl = trimmedVal;
    }
  }

  return clients;
}

export function buildMcpClientConfigJson(params: {
  clientId: McpConfigTemplateClientId;
  sbrsMcpBin: string;
  serverProfile: McpServerProfile;
  outputDir: string;
}): string {
  const typedStdio = params.clientId === "cursor" || params.clientId === "claude";
  const makeEntry = (args: string[]): Record<string, unknown> => {
    const entry: Record<string, unknown> = {};
    if (typedStdio) {
      entry.type = "stdio";
    }
    entry.command = params.sbrsMcpBin;
    entry.args = args;
    entry.env = {
      SB_MCP_OUTPUT_DIR: params.outputDir,
    };
    return entry;
  };

  const servers: Record<string, unknown> = {};
  if (params.serverProfile === "dev") {
    servers["seleniumbase-dev"] = makeEntry(["--server", "dev"]);
  } else {
    servers.seleniumbase = makeEntry(["--server", params.serverProfile]);
    servers["seleniumbase-dev"] = makeEntry(["--server", "dev"]);
  }

  return `${JSON.stringify({ mcpServers: servers }, null, 2)}\n`;
}

export function probeLocalMcpHttp(listenAddr = DEFAULT_MCP_HTTP_LISTEN): Promise<McpHttpProbe> {
  const endpointUrl = `http://${listenAddr}/mcp`;
  return new Promise((resolve) => {
    const [host, portText] = listenAddr.split(":");
    const port = Number.parseInt(portText ?? "8931", 10);
    const req = http.request(
      {
        host: host || "127.0.0.1",
        port: Number.isNaN(port) ? 8931 : port,
        path: "/mcp",
        method: "GET",
        timeout: 1_500,
      },
      (res) => {
        res.resume();
        resolve({
          listenAddr,
          endpointUrl,
          reachable: true,
          statusCode: res.statusCode,
          detail: `Listening on ${endpointUrl} (HTTP ${res.statusCode ?? 200})`,
        });
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({
        listenAddr,
        endpointUrl,
        reachable: false,
        detail: `No response from ${endpointUrl} (timed out)`,
      });
    });
    req.on("error", () => {
      resolve({
        listenAddr,
        endpointUrl,
        reachable: false,
        detail: `Not listening on ${endpointUrl}`,
      });
    });
    req.end();
  });
}

export function startLocalMcpHttpServer(
  sbrsMcpBin: string,
  profile: McpServerProfile,
  listenAddr = DEFAULT_MCP_HTTP_LISTEN,
  cwd?: string,
): Promise<{ pid: number; endpointUrl: string; logLine: string }> {
  const validatedBinary = validateBinaryPath(sbrsMcpBin);
  const args = ["--server", profile, "--listen", listenAddr];

  return new Promise((resolve, reject) => {
    const child = spawn(validatedBinary, args, {
      cwd,
      env: buildChildEnv(),
      detached: true,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let settled = false;
    let stderrBuf = "";

    const finish = (logLine: string): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      child.stdout?.destroy();
      child.stderr?.destroy();
      child.unref();
      resolve({
        pid: child.pid ?? 0,
        endpointUrl: `http://${listenAddr}/mcp`,
        logLine,
      });
    };

    const fail = (err: SbrsError): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      reject(err);
    };

    child.stderr?.on("data", (chunk: Buffer) => {
      stderrBuf += chunk.toString("utf8");
      const clean = stripAnsi(stderrBuf);
      if (clean.includes("listening on http://")) {
        finish(firstDiagnosticLine(clean) || `Listening on http://${listenAddr}/mcp`);
      }
    });

    child.once("error", (err: NodeJS.ErrnoException) => {
      fail(
        new SbrsError({
          kind: err.code === "ENOENT" ? "not_found" : "io",
          title:
            err.code === "ENOENT"
              ? `Executable not found: ${validatedBinary}`
              : "Failed to start sbrs-mcp",
          message: err.message,
          remediation: "Set sbrs-mcp binary path in Raycast Extension Preferences.",
          command: validatedBinary,
          args,
        }),
      );
    });

    child.once("exit", (code) => {
      if (settled) {
        return;
      }
      const cleanErr = stripAnsi(stderrBuf).trim();
      fail(
        new SbrsError({
          kind: "exit_error",
          title: `sbrs-mcp exited with status ${code ?? 1}`,
          message: firstDiagnosticLine(cleanErr) || "MCP HTTP server stopped before listening.",
          remediation: "Check whether port 8931 is already in use.",
          command: validatedBinary,
          args,
          exitCode: code,
          stderr: cleanErr,
        }),
      );
    });

    const timer = setTimeout(() => {
      finish(firstDiagnosticLine(stripAnsi(stderrBuf)) || `Started on http://${listenAddr}/mcp`);
    }, 2_500);
  });
}
