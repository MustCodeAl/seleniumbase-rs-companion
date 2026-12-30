import type { Dirent } from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { SbrsError, runBinary } from "./sbrs.ts";

const MAX_PREVIEW_BYTES = 64 * 1024;

export interface LocalTestTarget {
  id: string;
  name: string;
  kind: "rust_test" | "scenario";
  filePath?: string;
  subtitle: string;
}

export type ArtifactCategory =
  | "screenshot"
  | "page_source"
  | "console_log"
  | "har"
  | "json"
  | "video"
  | "other";

export interface LogArtifact {
  id: string;
  fileName: string;
  relativePath: string;
  path: string;
  testCase: string;
  category: ArtifactCategory;
  sizeBytes: number;
  modifiedAtMs: number;
}

export function parseTestListOutput(stdout: string): LocalTestTarget[] {
  const seen = new Set<string>();
  const targets: LocalTestTarget[] = [];

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    const testMatch = /^([A-Za-z0-9_:$#-]+):\s+test$/.exec(line);
    if (testMatch?.[1]) {
      const name = testMatch[1];
      const id = `rust_test:${name}`;
      if (!seen.has(id)) {
        seen.add(id);
        targets.push({
          id,
          name,
          kind: "rust_test",
          subtitle: "Rust test (sbrs test)",
        });
      }
    }
  }
  return targets;
}

async function discoverWorkspaceScenarios(workspaceDir: string): Promise<LocalTestTarget[]> {
  const candidates = [
    workspaceDir,
    path.join(workspaceDir, "scenarios"),
    path.join(workspaceDir, "tests", "scenarios"),
    path.join(workspaceDir, "examples"),
  ];
  const results: LocalTestTarget[] = [];
  const seenPaths = new Set<string>();

  for (const dir of candidates) {
    let entries: Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (seenPaths.has(fullPath)) {
        continue;
      }
      if (await isScenarioJsonFile(fullPath)) {
        seenPaths.add(fullPath);
        const rel = path.relative(workspaceDir, fullPath);
        results.push({
          id: `scenario:${rel}`,
          name: entry.name,
          kind: "scenario",
          filePath: fullPath,
          subtitle: `Scenario (${rel})`,
        });
      }
    }
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
}

async function isScenarioJsonFile(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(filePath);
    if (stat.size === 0 || stat.size > 512 * 1024) {
      return false;
    }
    const text = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return false;
    }
    const obj = parsed as Record<string, unknown>;
    return Array.isArray(obj.steps);
  } catch {
    return false;
  }
}

export async function discoverLocalTargets(
  sbrsBin: string,
  workspaceDir: string,
): Promise<{ targets: LocalTestTarget[]; testListWarning?: string }> {
  const scenariosPromise = discoverWorkspaceScenarios(workspaceDir);
  const listPromise = runBinary(sbrsBin, ["test", "--list"], {
    cwd: workspaceDir,
    timeoutMs: 30_000,
  }).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  const [scenarios, listOutcome] = await Promise.all([scenariosPromise, listPromise]);

  if (listOutcome.ok) {
    const rustTests = parseTestListOutput(listOutcome.value.stdout);
    return { targets: [...scenarios, ...rustTests] };
  }
  const { error } = listOutcome;
  if (error instanceof SbrsError && error.kind === "not_found") {
    throw error;
  }
  const warning =
    error instanceof SbrsError
      ? error.message
      : error instanceof Error
        ? error.message
        : "Could not list Cargo tests in workspace.";
  return {
    targets: scenarios,
    testListWarning: warning,
  };
}

export function classifyArtifact(fileName: string): ArtifactCategory {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".webp") {
    return "screenshot";
  }
  if (ext === ".html" || ext === ".htm") {
    return "page_source";
  }
  if (ext === ".har") {
    return "har";
  }
  if (ext === ".json" || ext === ".jsonl") {
    return "json";
  }
  if (ext === ".log" || ext === ".txt" || ext === ".csv" || ext === ".xml") {
    return "console_log";
  }
  if (ext === ".mp4" || ext === ".webm" || ext === ".gif") {
    return "video";
  }
  return "other";
}

export async function scanLatestLogs(workspaceDir: string): Promise<{
  logsDir: string;
  exists: boolean;
  artifacts: LogArtifact[];
}> {
  const logsDir = path.join(workspaceDir, "latest_logs");
  try {
    const stat = await fs.stat(logsDir);
    if (!stat.isDirectory()) {
      return { logsDir, exists: false, artifacts: [] };
    }
  } catch {
    return { logsDir, exists: false, artifacts: [] };
  }

  const pendingFiles: Array<{ fullPath: string; fileName: string }> = [];
  const maxEntries = 500;
  const maxDepth = 4;

  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > maxDepth || pendingFiles.length >= maxEntries) {
      return;
    }
    let entries: Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const subdirs: string[] = [];
    for (const entry of entries) {
      if (pendingFiles.length >= maxEntries) {
        return;
      }
      if (entry.name.startsWith(".")) {
        continue;
      }
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        subdirs.push(fullPath);
      } else if (entry.isFile()) {
        pendingFiles.push({ fullPath, fileName: entry.name });
      }
    }
    for (const subdir of subdirs) {
      if (pendingFiles.length >= maxEntries) {
        break;
      }
      await walk(subdir, depth + 1);
    }
  };

  await walk(logsDir, 0);

  const artifacts: LogArtifact[] = [];
  const statConcurrency = 16;
  let nextIndex = 0;
  const statWorker = async (): Promise<void> => {
    while (nextIndex < pendingFiles.length) {
      const candidate = pendingFiles[nextIndex++];
      if (!candidate) {
        break;
      }
      try {
        const stat = await fs.stat(candidate.fullPath);
        const relativePath = path.relative(logsDir, candidate.fullPath);
        const segments = relativePath.split(path.sep);
        const testCase = segments.length > 1 && segments[0] ? segments[0] : "latest_logs";
        artifacts.push({
          id: relativePath,
          fileName: candidate.fileName,
          relativePath,
          path: candidate.fullPath,
          testCase,
          category: classifyArtifact(candidate.fileName),
          sizeBytes: stat.size,
          modifiedAtMs: stat.mtimeMs,
        });
      } catch {
        // Skip files removed concurrently during scan.
      }
    }
  };

  const workerCount = Math.min(statConcurrency, pendingFiles.length);
  await Promise.all(Array.from({ length: workerCount }, () => statWorker()));
  artifacts.sort((a, b) => b.modifiedAtMs - a.modifiedAtMs);
  return { logsDir, exists: true, artifacts };
}

export async function readArtifactPreview(artifact: LogArtifact): Promise<string | undefined> {
  if (
    artifact.category === "screenshot" ||
    artifact.category === "video" ||
    artifact.category === "other"
  ) {
    return undefined;
  }
  try {
    const handle = await fs.open(artifact.path, "r");
    try {
      const length = Math.min(artifact.sizeBytes, MAX_PREVIEW_BYTES);
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await handle.read(buffer, 0, length, 0);
      const text = buffer.subarray(0, bytesRead).toString("utf8");
      const truncated = artifact.sizeBytes > MAX_PREVIEW_BYTES ? "\n... (truncated at 64 KiB)" : "";
      return `${text}${truncated}`;
    } finally {
      await handle.close();
    }
  } catch {
    return undefined;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}
