import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";
import { getSeveritySymbol } from "./symbols.js";
import { renderFindingBox } from "./box.js";

export function renderCompactFinding(f: { id: string; severity: string; confidence: number; title: string; file: string; line: number; code?: string }, caps = detectTerminal()): string {
  const sym = getSeveritySymbol(f.severity, caps);
  const sevColor = caps.supportsColor
    ? f.severity === "critical"
      ? colors.critical
      : f.severity === "high"
        ? colors.high
        : f.severity === "medium"
          ? colors.warning
          : colors.low
    : (s: string) => s;
  const line = f.code?.split("\n")[0]?.slice(0, 60) ?? "";
  const parts = [
    `${sym} ${sevColor(f.severity.toUpperCase().padEnd(9))} ${colors.bold(`[${f.id}]`)} ${f.title}`,
    `  ${colors.dim(`${f.file}:${f.line}`)}  Confidence: ${Math.round(f.confidence * 100)}%`,
  ];
  if (line) parts.push(`  ${colors.dim("│")} ${line}`);
  return parts.join("\n");
}

export function renderDetailedFinding(params: {
  id: string;
  severity: string;
  confidence: number;
  title: string;
  file: string;
  line: number;
  column?: number;
  code?: string;
  description: string;
  impact?: string;
  recommendation: string;
  evidence: string[];
  detectors: string[];
  caps?: ReturnType<typeof detectTerminal>;
}): string {
  const caps = params.caps ?? detectTerminal();
  return renderFindingBox({
    id: params.id,
    severity: params.severity,
    confidence: params.confidence,
    title: params.title,
    file: params.file,
    line: params.line,
    code: params.code,
    why: params.impact ?? params.description,
    fix: params.recommendation,
    detectors: params.detectors.join(" + "),
    caps,
  });
}
