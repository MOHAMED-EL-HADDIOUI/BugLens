import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";
import { getSeveritySymbol } from "./symbols.js";

export interface SummaryData {
  health: number;
  healthBreakdown: { security: number; reliability: number; maintainability: number; performance: number };
  counts: Record<string, number>;
  total: number;
  duration: number;
  ai?: { enabled: boolean; provider?: string; model?: string; verified?: number; uncertain?: number; rejected?: number; redacted?: number };
  patches?: number;
  reports?: { json?: string; html?: string; sarif?: string; markdown?: string };
  timings?: Map<string, number>;
  verbose?: boolean;
}

export function renderSummary(data: SummaryData, caps = detectTerminal()): string {
  const lines: string[] = [];
  const width = 48;
  const border = caps.supportsAnsi ? "─".repeat(width) : "-".repeat(width);
  const title = "BUGLENS COMPLETE";
  const pad = Math.floor((width - title.length) / 2);
  lines.push(colors.dim(border));
  lines.push(colors.bold(" ".repeat(pad) + title + " ".repeat(width - pad - title.length)));
  lines.push(colors.dim(border));
  lines.push("");
  lines.push(`${colors.bold("Health Score".padEnd(18))} ${healthColor(data.health, caps)(String(data.health).padStart(3) + " / 100")}`);
  lines.push("");
  lines.push(`${colors.bold("Issues".padEnd(18))} ${String(data.total).padStart(3)}`);
  for (const sev of ["critical", "high", "medium", "low"] as const) {
    const count = data.counts[sev] ?? 0;
    if (count === 0) continue;
    const sym = getSeveritySymbol(sev, caps);
    const color = sev === "critical" ? colors.critical : sev === "high" ? colors.high : sev === "medium" ? colors.warning : colors.low;
    lines.push(`${sym} ${color(sev.charAt(0).toUpperCase() + sev.slice(1).padEnd(10))} ${String(count).padStart(3)}`);
  }
  lines.push("");
  if (data.ai?.enabled) {
    lines.push(`${colors.bold("AI Verified".padEnd(18))} ${String(data.ai.verified ?? 0).padStart(3)}`);
    if (data.ai.uncertain) lines.push(`  Uncertain ${String(data.ai.uncertain).padStart(3)}`);
    if (data.ai.rejected) lines.push(`  Rejected ${String(data.ai.rejected).padStart(3)}`);
    if (data.ai.redacted) lines.push(`  Secrets redacted ${String(data.ai.redacted).padStart(3)}`);
  } else {
    lines.push(colors.dim("AI Verification: OFF"));
  }
  if (data.patches !== undefined) lines.push(`${colors.bold("Potential Fixes".padEnd(18))} ${String(data.patches).padStart(3)}`);
  lines.push(`${colors.bold("Scan Time".padEnd(18))} ${data.duration.toFixed(1)}s`);
  lines.push("");
  if (data.reports && Object.keys(data.reports).length) {
    lines.push(colors.bold("Reports"));
    for (const [k, v] of Object.entries(data.reports)) {
      if (v) lines.push(`  ${k.toUpperCase().padEnd(6)} ${v}`);
    }
    lines.push("");
  }
  lines.push(colors.dim("Run:"));
  lines.push(colors.dim("  buglens explain <file>:<line>"));
  lines.push(colors.dim("  buglens fix ."));
  if (data.verbose && data.timings) {
    lines.push("");
    lines.push(colors.bold("Timing (verbose)"));
    for (const [label, ms] of data.timings) {
      lines.push(`  ${label.padEnd(18)} ${(ms / 1000).toFixed(2)}s`);
    }
    lines.push(`  ${"Total".padEnd(18)} ${(data.duration).toFixed(2)}s`);
  }
  // Developer moment
  const moment = getDeveloperMoment(data, caps);
  if (moment) {
    lines.push("");
    lines.push(moment);
  }
  return lines.join("\n");
}

function healthColor(health: number, caps: ReturnType<typeof detectTerminal>): (s: string) => string {
  if (!caps.supportsColor) return (s: string) => s;
  if (health >= 80) return colors.success;
  if (health >= 50) return colors.warning;
  return colors.danger;
}

function getDeveloperMoment(data: SummaryData, caps: ReturnType<typeof detectTerminal>): string | null {
  const d = caps.supportsColor ? colors.dim : (s: string) => s;
  const success = caps.supportsColor ? colors.success : (s: string) => s;
  const warning = caps.supportsColor ? colors.warning : (s: string) => s;
  if (data.counts.critical > 0) {
    return warning(`⚠ ${data.counts.critical} critical security issue${data.counts.critical > 1 ? "s" : ""} requires attention.`);
  }
  if (data.counts.high > 0 && data.health < 50) {
    return warning(`⚠ ${data.counts.high} high severity issues — review recommended.`);
  }
  if (data.total === 0) {
    return success("✓ No issues found. Nice work.");
  }
  if (data.health >= 80 && data.total > 0) {
    return success("✓ Codebase in good health — keep it up.");
  }
  if (data.total > 0 && data.total < 5) {
    return d("✓ Few issues — quick wins available.");
  }
  return null;
}
