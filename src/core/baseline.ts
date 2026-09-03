import { existsSync, readFileSync, writeFileSync, mkdirSync, unlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import type { Finding } from "./findings/types.js";

export interface BaselineEntry {
  fingerprint: string;
  id: string;
  severity: string;
  file: string;
  line: number;
}

export interface Baseline {
  version: string;
  created: string;
  project: string;
  findings: BaselineEntry[];
}

const BASELINE_PATH = ".buglens/baseline.json";
const VERSION = "1";

function baselinePath(root: string): string {
  return join(root, BASELINE_PATH);
}

export function loadBaseline(root: string): Baseline | null {
  const p = baselinePath(root);
  if (!existsSync(p)) return null;
  try {
    const raw = readFileSync(p, "utf8");
    const parsed = JSON.parse(raw) as Baseline;
    if (!parsed.findings) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveBaseline(root: string, findings: Finding[]): Baseline {
  const entries: BaselineEntry[] = findings.map((f) => ({
    fingerprint: f.fingerprint ?? "",
    id: f.id,
    severity: f.severity,
    file: f.file,
    line: f.line,
  }));
  const baseline: Baseline = {
    version: VERSION,
    created: new Date().toISOString(),
    project: root,
    findings: entries,
  };
  const p = baselinePath(root);
  mkdirSync(dirname(p), { recursive: true });
  // Never store source code, only fingerprints
  writeFileSync(p, JSON.stringify(baseline, null, 2), "utf8");
  return baseline;
}

export function clearBaseline(root: string): boolean {
  const p = baselinePath(root);
  if (existsSync(p)) {
    try {
      unlinkSync(p);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export interface BaselineDiff {
  existing: number;
  newFindings: Finding[];
  resolved: BaselineEntry[];
  unchanged: number;
}

export function diffBaseline(baseline: Baseline | null, current: Finding[]): BaselineDiff {
  if (!baseline) {
    return { existing: 0, newFindings: current, resolved: [], unchanged: 0 };
  }
  const baseSet = new Set(baseline.findings.map((e) => e.fingerprint));
  const currSet = new Set(current.map((f) => f.fingerprint));

  const newFindings = current.filter((f) => !baseSet.has(f.fingerprint ?? ""));
  const resolved = baseline.findings.filter((e) => !currSet.has(e.fingerprint));
  const unchanged = current.filter((f) => baseSet.has(f.fingerprint ?? "")).length;

  return {
    existing: baseline.findings.length,
    newFindings,
    resolved,
    unchanged,
  };
}

export function baselineSummary(baseline: Baseline | null): string {
  if (!baseline) return "No baseline found. Run buglens baseline create";
  const counts: Record<string, number> = {};
  for (const e of baseline.findings) counts[e.severity] = (counts[e.severity] ?? 0) + 1;
  const lines: string[] = [];
  lines.push(`Baseline: ${baseline.findings.length} findings (${new Date(baseline.created).toLocaleDateString()})`);
  for (const s of ["critical", "high", "medium", "low", "info"]) {
    if (counts[s]) lines.push(`  ${s} ${counts[s]}`);
  }
  return lines.join("\n");
}
