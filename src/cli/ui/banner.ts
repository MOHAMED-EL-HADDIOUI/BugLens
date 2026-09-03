import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";

const BANNER_LINES = [
  "██████╗ ██╗   ██╗ ██████╗ ██╗     ███████╗███╗   ██╗███████╗",
  "██╔══██╗██║   ██║██╔════╝ ██║     ██╔════╝████╗  ██║██╔════╝",
  "██████╔╝██║   ██║██║  ███╗██║     █████╗  ██╔██╗ ██║███████╗",
  "██╔══██╗██║   ██║██║   ██║██║     ██╔════╝ ██║╚██╗██║╚════██║",
  "██████╔╝╚██████╔╝╚██████╔╝███████╗███████╗ ██║ ╚████║███████║",
  "╚═════╝  ╚═════╝  ╚═════╝ ╚══════╝╚══════╝ ╚═╝  ╚═══╝╚══════╝",
];

export function renderBanner(version: string, caps = detectTerminal()): string {
  const out: string[] = [];
  // Use colors only if supported
  const colorize = caps.supportsColor ? (s: string) => colors.brand(s) : (s: string) => s;
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;

  for (const line of BANNER_LINES) out.push(colorize(line));
  out.push("");
  out.push(dim("        AI-Powered Code Intelligence"));
  out.push(dim("        Detect • Verify • Fix • Protect"));
  out.push("");
  // Version line — adapt width
  const ver = `BugLens v${version}`;
  const sub = "AI Code Intelligence Engine";
  out.push(`  ${colorize(ver)}  ${dim("—")}  ${dim(sub)}`);
  return out.join("\n");
}

export function renderMiniBanner(version: string, caps = detectTerminal()): string {
  const c = caps.supportsColor ? colors.brand : (s: string) => s;
  const d = caps.supportsColor ? colors.dim : (s: string) => s;
  return `${c("BugLens")} ${d(`v${version}`)}  ${d("—")}  ${d("AI Code Intelligence Engine")}`;
}
