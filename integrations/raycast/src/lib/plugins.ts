import { runBinary } from "./sbrs.ts";

export interface PluginCapability {
  name: string;
  risk: string;
  enforced: boolean;
  requiresOperator: boolean;
  optional: boolean;
}

export interface PluginSummary {
  name: string;
  source: "built-in" | "installed" | "catalog";
  sourceLabel: string;
  category: string;
  enabled: boolean;
  installed: boolean;
  version?: string;
  summary: string;
  highestRisk?: string;
  capabilities: PluginCapability[];
}

export function parsePluginListOutput(stdout: string): PluginSummary[] {
  const plugins: PluginSummary[] = [];
  let inInstalledSection = false;

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed.startsWith("Installed plugins (")) {
      inInstalledSection = true;
      continue;
    }
    if (
      trimmed.startsWith("NAME ") ||
      trimmed.startsWith("Turn one on with") ||
      trimmed.startsWith("Plugins enabled but not in this build:") ||
      trimmed.startsWith("No plugins:")
    ) {
      continue;
    }

    const columns = trimmed.split(/\s{2,}/);
    if (!inInstalledSection && columns.length >= 4) {
      const [name, category, enabledText, ...summaryParts] = columns;
      if (!name || !category || !enabledText) {
        continue;
      }
      plugins.push({
        name,
        source: "built-in",
        sourceLabel: "built-in",
        category,
        enabled: enabledText.toLowerCase() === "yes",
        installed: true,
        summary: summaryParts.join("  "),
        capabilities: [],
      });
    } else if (inInstalledSection && columns.length >= 4) {
      const [name, version, enabledText, ...summaryParts] = columns;
      if (!name || !version || !enabledText) {
        continue;
      }
      plugins.push({
        name,
        source: "installed",
        sourceLabel: "installed",
        category: "user",
        version,
        enabled: enabledText.toLowerCase() === "yes",
        installed: true,
        summary: summaryParts.join("  "),
        capabilities: [],
      });
    }
  }

  return plugins;
}

export function parsePluginSearchOutput(stdout: string): PluginSummary[] {
  const results: PluginSummary[] = [];

  for (const rawLine of stdout.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("NAME ") || trimmed.startsWith("No matching plugins")) {
      continue;
    }
    const columns = trimmed.split(/\s{2,}/);
    if (columns.length < 4) {
      continue;
    }
    const [name, sourceLabel, installedText, ...summaryParts] = columns;
    if (!name || !sourceLabel || !installedText) {
      continue;
    }
    const isBuiltIn = sourceLabel.startsWith("built-in");
    const installed = isBuiltIn || installedText.toLowerCase() === "yes";
    const categoryMatch = /\(([^)]+)\)/.exec(sourceLabel);
    results.push({
      name,
      source: isBuiltIn ? "built-in" : installed ? "installed" : "catalog",
      sourceLabel,
      category: categoryMatch?.[1] ?? "community",
      enabled: false,
      installed,
      summary: summaryParts.join("  "),
      capabilities: [],
    });
  }

  return results;
}

interface RawAuditCapability {
  name?: string;
  risk?: string;
  enforced?: boolean;
  requires_operator?: boolean;
  optional?: boolean;
}

interface RawAuditBuiltin {
  name?: string;
  category?: string;
  enabled?: boolean;
  highest_risk?: string;
  capabilities?: RawAuditCapability[];
}

interface RawAuditInstalled {
  name?: string;
  version?: string;
  enabled?: boolean;
}

export function parsePluginAuditJson(stdout: string): {
  builtinByName: Map<
    string,
    { enabled: boolean; highestRisk?: string; capabilities: PluginCapability[] }
  >;
  installedByName: Map<string, { version?: string; enabled: boolean }>;
} {
  const builtinByName = new Map<
    string,
    { enabled: boolean; highestRisk?: string; capabilities: PluginCapability[] }
  >();
  const installedByName = new Map<string, { version?: string; enabled: boolean }>();

  try {
    const parsed = JSON.parse(stdout) as {
      builtin?: RawAuditBuiltin[];
      installed?: RawAuditInstalled[];
    };
    if (Array.isArray(parsed.builtin)) {
      for (const item of parsed.builtin) {
        if (!item.name) {
          continue;
        }
        const caps: PluginCapability[] = Array.isArray(item.capabilities)
          ? item.capabilities
              .filter((c): c is RawAuditCapability & { name: string } => typeof c.name === "string")
              .map((c) => ({
                name: c.name,
                risk: c.risk ?? "unknown",
                enforced: Boolean(c.enforced),
                requiresOperator: Boolean(c.requires_operator),
                optional: Boolean(c.optional),
              }))
          : [];
        builtinByName.set(item.name, {
          enabled: Boolean(item.enabled),
          highestRisk: item.highest_risk,
          capabilities: caps,
        });
      }
    }
    if (Array.isArray(parsed.installed)) {
      for (const item of parsed.installed) {
        if (!item.name) {
          continue;
        }
        installedByName.set(item.name, {
          version: item.version,
          enabled: Boolean(item.enabled),
        });
      }
    }
  } catch {
    // Audit JSON is supplemental; ignore parse errors and rely on `sbrs plugin list`.
  }

  return { builtinByName, installedByName };
}

export async function loadAllPlugins(sbrsBin: string, workspaceDir: string): Promise<PluginSummary[]> {
  const [listResult, searchResult, auditResult] = await Promise.allSettled([
    runBinary(sbrsBin, ["plugin", "list"], { cwd: workspaceDir }),
    runBinary(sbrsBin, ["plugin", "search"], { cwd: workspaceDir }),
    runBinary(sbrsBin, ["plugin", "audit", "--all", "--json"], { cwd: workspaceDir }),
  ]);
  if (listResult.status === "rejected") {
    throw listResult.reason;
  }
  const listed = parsePluginListOutput(listResult.value.stdout);

  const auditData =
    auditResult.status === "fulfilled"
      ? parsePluginAuditJson(auditResult.value.stdout)
      : { builtinByName: new Map(), installedByName: new Map() };

  const byKey = new Map<string, PluginSummary>();
  for (const plugin of listed) {
    const key = `${plugin.source}:${plugin.name}`;
    const builtinAudit = plugin.source === "built-in" ? auditData.builtinByName.get(plugin.name) : undefined;
    const installedAudit =
      plugin.source === "installed" ? auditData.installedByName.get(plugin.name) : undefined;
    byKey.set(key, {
      ...plugin,
      enabled: builtinAudit?.enabled ?? installedAudit?.enabled ?? plugin.enabled,
      version: installedAudit?.version ?? plugin.version,
      highestRisk: builtinAudit?.highestRisk,
      capabilities: builtinAudit?.capabilities ?? [],
    });
  }

  if (searchResult.status === "fulfilled") {
    const searched = parsePluginSearchOutput(searchResult.value.stdout);
    for (const hit of searched) {
      const existingBuiltIn = byKey.get(`built-in:${hit.name}`);
      const existingInstalled = byKey.get(`installed:${hit.name}`);
      if (existingBuiltIn || existingInstalled) {
        continue;
      }
      byKey.set(`catalog:${hit.name}`, hit);
    }
  }

  return [...byKey.values()];
}
