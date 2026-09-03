import { loadHistory, type HistoryEntry } from "./history.js";
import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";

export function renderHistory(caps = detectTerminal()): string {
  const entries = loadHistory();
  if (!entries.length) {
    return colors.dim("No scan history yet. Run buglens scan .");
  }
  const lines: string[] = [];
  lines.push(colors.bold("Recent Scans"));
  lines.push(colors.dim("─".repeat(48)));
  lines.push("");

  // Group by Today / Yesterday / Earlier
  const now = new Date();
  const todayStr = now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yStr = yesterday.toDateString();

  let lastGroup = "";
  for (const e of [...entries].reverse().slice(0, 20)) {
    const d = new Date(e.timestamp);
    const group = d.toDateString() === todayStr ? "Today" : d.toDateString() === yStr ? "Yesterday" : d.toLocaleDateString();
    if (group !== lastGroup) {
      lines.push(colors.bold(group));
      lastGroup = group;
    }
    const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const proj = e.project.padEnd(14);
    const health = `${String(e.health).padStart(2)}/100`.padEnd(8);
    const findings = `${e.findings} findings`;
    const color = e.health >= 80 ? colors.success : e.health >= 50 ? colors.warning : colors.danger;
    lines.push(`  ${colors.dim(time)}  ${proj}  ${color(health)}  ${findings}`);
  }
  return lines.join("\n");
}

export function renderCompare(caps = detectTerminal()): string {
  const entries = loadHistory();
  if (entries.length < 2) {
    return colors.dim("Need at least 2 scans to compare. Run buglens scan . twice.");
  }
  const prev = entries[entries.length - 2];
  const curr = entries[entries.length - 1];
  const lines: string[] = [];
  lines.push(colors.bold("BugLens Comparison"));
  lines.push(colors.dim("─".repeat(48)));
  lines.push("");
  lines.push(colors.bold("Health"));
  lines.push(`  Previous   ${String(prev.health).padStart(3)}`);
  lines.push(`  Current    ${String(curr.health).padStart(3)}`);
  const diff = curr.health - prev.health;
  const arrow = diff > 0 ? "▲" : diff < 0 ? "▼" : "—";
  const diffColor = diff > 0 ? colors.success : diff < 0 ? colors.danger : colors.dim;
  lines.push(`  Change    ${diffColor(`${diff > 0 ? "+" : ""}${diff} ${arrow}`)}`);
  lines.push("");
  lines.push(colors.bold("Findings"));
  const show = (label: string, a: number, b: number) => {
    lines.push(`  ${label.padEnd(9)} ${String(a).padStart(3)} → ${String(b).padStart(3)}`);
  };
  show("Critical", prev.critical, curr.critical);
  show("High", prev.high, curr.high);
  show("Medium", prev.medium, curr.medium);
  show("Low", prev.low, curr.low);
  lines.push("");
  const resolved = Math.max(0, prev.findings - curr.findings);
  const introduced = Math.max(0, curr.findings - prev.findings);
  lines.push(`Resolved     ${resolved}`);
  lines.push(`Introduced    ${introduced}`);
  lines.push("");
  if (curr.health > prev.health) lines.push(colors.success("✓ Code health improved"));
  else if (curr.health < prev.health) lines.push(colors.warning("⚠ Health decreased"));
  else lines.push(colors.dim("— No change"));
  return lines.join("\n");
}
