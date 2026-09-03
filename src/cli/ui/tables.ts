import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";
import { getSeveritySymbol } from "./symbols.js";

export function renderHealthTable(health: { overall: number; security: number; reliability: number; maintainability: number; performance: number }, caps = detectTerminal()): string {
  const rows: [string, number][] = [
    ["Security", health.security],
    ["Reliability", health.reliability],
    ["Maintainability", health.maintainability],
    ["Performance", health.performance],
  ];
  const lines: string[] = [];
  const width = 36;
  const barWidth = 16;
  for (const [label, val] of rows) {
    const filled = Math.round((val / 100) * barWidth);
    const bar = "█".repeat(filled) + "░".repeat(barWidth - filled);
    const color = val >= 80 ? colors.success : val >= 50 ? colors.warning : colors.danger;
    const barStr = caps.supportsColor ? color(bar) : bar;
    lines.push(`${label.padEnd(16)} ${barStr} ${String(val).padStart(3)}`);
  }
  return lines.join("\n");
}

export function renderFindingsCounts(counts: Record<string, number>, caps = detectTerminal()): string {
  const order = ["critical", "high", "medium", "low", "info"] as const;
  const lines: string[] = [];
  for (const sev of order) {
    const count = counts[sev] ?? 0;
    const sym = getSeveritySymbol(sev, caps);
    const color = sev === "critical" ? colors.critical : sev === "high" ? colors.high : sev === "medium" ? colors.warning : sev === "low" ? colors.low : colors.info;
    const label = sev.toUpperCase().padEnd(10);
    lines.push(`${sym} ${color(label)} ${String(count).padStart(3)}`);
  }
  return lines.join("\n");
}

export function renderRepoSummary(repo: string, files: number, langs: string[], caps = detectTerminal()): string {
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;
  const lines: string[] = [];
  lines.push(`${bold("Repository")}`);
  lines.push(`  ${repo}`);
  lines.push("");
  lines.push(`${bold("Scanning")}`);
  lines.push(`  ${files} files`);
  for (const lang of langs.slice(0, 6)) {
    // Count per lang would be provided by caller; here just list
    lines.push(`  ${lang}`);
  }
  return lines.join("\n");
}
