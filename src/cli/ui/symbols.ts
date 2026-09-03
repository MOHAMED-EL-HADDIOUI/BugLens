import { detectTerminal } from "./terminal.js";

export const SEVERITY_SYMBOLS: Record<string, string> = {
  critical: "●",
  high: "▲",
  medium: "◆",
  low: "•",
  info: "ℹ",
};

export const SEVERITY_SYMBOLS_ASCII: Record<string, string> = {
  critical: "[!]",
  high: "[H]",
  medium: "[M]",
  low: "[L]",
  info: "[i]",
};

export const STATUS = {
  step: "◉",
  success: "✓",
  error: "✗",
  warning: "⚠",
  bullet: "•",
  arrow: "→",
  dot: "•",
  info: "ℹ",
  spark: "✦",
};

export const STATUS_ASCII = {
  step: ">",
  success: "v",
  error: "x",
  warning: "!",
  bullet: "-",
  arrow: "->",
  dot: ".",
  info: "i",
  spark: "*",
};

export function getSeveritySymbol(sev: string, caps = detectTerminal()): string {
  if (!caps.supportsAnsi) return SEVERITY_SYMBOLS_ASCII[sev] ?? "•";
  return SEVERITY_SYMBOLS[sev] ?? "•";
}

export function getStatusSymbol(kind: keyof typeof STATUS, caps = detectTerminal()): string {
  if (!caps.supportsAnsi) return STATUS_ASCII[kind] ?? "*";
  return STATUS[kind] ?? "•";
}
