import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";
import { renderProgressBar } from "./progress.js";

export interface DashboardState {
  project: string;
  files: number;
  progress: number; // 0-100
  phase: string;
  findings: { critical: number; high: number; medium: number; low: number };
  health: number;
  ai: "OFF" | "VERIFYING" | "ON";
}

export function renderDashboard(state: DashboardState, caps = detectTerminal()): string {
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;
  const width = 56;
  const border = "─".repeat(width);
  const lines: string[] = [];
  lines.push(dim(border));
  lines.push(bold(" BUGLENS LIVE".padEnd(width)));
  lines.push(dim("├" + border.slice(1, -1) + "┤"));
  lines.push(`│ ${"Project".padEnd(12)} ${state.project.padEnd(width - 15)} │`);
  lines.push(`│ ${"Files".padEnd(12)} ${String(state.files).padEnd(width - 15)} │`);
  lines.push(`│ ${"Progress".padEnd(12)} ${renderProgressBar(state.progress, 20, caps).padEnd(width - 15)} │`);
  lines.push(`│ ${"".padEnd(width - 2)} │`);
  lines.push(`│ ${"Phase".padEnd(12)} ${state.phase.padEnd(width - 15)} │`);
  lines.push(`│ ${"".padEnd(width - 2)} │`);
  lines.push(`│ ${bold("Findings".padEnd(width - 2))} │`);
  lines.push(`│   ${"Critical".padEnd(10)} ${String(state.findings.critical).padStart(3)}${" ".repeat(width - 28)} │`);
  lines.push(`│   ${"High".padEnd(10)} ${String(state.findings.high).padStart(3)}${" ".repeat(width - 28)} │`);
  lines.push(`│   ${"Medium".padEnd(10)} ${String(state.findings.medium).padStart(3)}${" ".repeat(width - 28)} │`);
  lines.push(`│   ${"Low".padEnd(10)} ${String(state.findings.low).padStart(3)}${" ".repeat(width - 28)} │`);
  lines.push(`│ ${"".padEnd(width - 2)} │`);
  const healthColor = state.health >= 80 ? colors.success : state.health >= 50 ? colors.warning : colors.danger;
  const healthStr = `${state.health}/100`;
  lines.push(`│ ${"Health".padEnd(12)} ${caps.supportsColor ? healthColor(healthStr) : healthStr}${" ".repeat(width - 25)} │`);
  lines.push(`│ ${"AI".padEnd(12)} ${state.ai.padEnd(width - 15)} │`);
  lines.push(dim("└" + border.slice(1, -1) + "┘"));
  return lines.join("\n");
}

export function shouldShowDashboard(caps = detectTerminal()): boolean {
  return caps.isInteractive && !caps.isCI && caps.supportsAnsi && !caps.noColor && !isRedirected();
}

function isRedirected(): boolean {
  return !process.stdout.isTTY;
}
