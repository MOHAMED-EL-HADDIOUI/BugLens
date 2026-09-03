import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";

export function renderBox(title: string, lines: string[], caps = detectTerminal()): string {
  const width = 56;
  const border = caps.supportsAnsi ? "─" : "-";
  const top = `┌─ ${title} ${border.repeat(Math.max(0, width - title.length - 4))}┐`;
  const bottom = `└${border.repeat(width)}┘`;
  const innerWidth = width - 2;
  const out: string[] = [];
  out.push(caps.supportsColor ? colors.dim(top) : top);
  for (const line of lines) {
    // Truncate if needed
    const truncated = line.length > innerWidth ? line.slice(0, innerWidth - 3) + "..." : line;
    const padded = truncated.padEnd(innerWidth);
    out.push(`│ ${padded} │`);
  }
  out.push(caps.supportsColor ? colors.dim(bottom) : bottom);
  return out.join("\n");
}

export function renderFindingBox(params: {
  id: string;
  severity: string;
  confidence: number;
  title: string;
  file: string;
  line: number;
  code?: string;
  why: string;
  fix: string;
  detectors: string;
  caps?: ReturnType<typeof detectTerminal>;
}): string {
  const caps = params.caps ?? detectTerminal();
  const sevColor = caps.supportsColor
    ? params.severity === "critical"
      ? colors.critical
      : params.severity === "high"
        ? colors.high
        : params.severity === "medium"
          ? colors.warning
          : params.severity === "low"
            ? colors.low
            : colors.info
    : (s: string) => s;

  const lines: string[] = [];
  lines.push(`${sevColor(params.severity.toUpperCase().padEnd(10))} Confidence: ${Math.round(params.confidence * 100)}%`);
  lines.push("");
  lines.push(params.title);
  lines.push("");
  lines.push(`${params.file}:${params.line}`);
  lines.push("");
  if (params.code) {
    const snippet = params.code.split("\n")[0]?.slice(0, 48) ?? "";
    lines.push(`${params.line} │ ${snippet}`);
    lines.push("");
  }
  lines.push("Why this matters");
  for (const l of wrapText(params.why, 48)) lines.push(l);
  lines.push("");
  lines.push("Recommended fix");
  for (const l of wrapText(params.fix, 48)) lines.push(l);
  lines.push("");
  lines.push(`Detector ${params.detectors}`);

  return renderBox(params.id, lines, caps);
}

function wrapText(text: string, width: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > width) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = cur ? cur + " " + w : w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
