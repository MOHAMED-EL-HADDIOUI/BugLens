import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { basename } from "node:path";

export interface HistoryEntry {
  timestamp: string; // ISO
  project: string; // basename
  root: string;
  files: number;
  findings: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  health: number;
  durationMs: number;
  languages: string[];
}

const MAX_ENTRIES = 20;

function historyPath(): string {
  // Use homedir to avoid storing in project (never source code)
  try {
    return join(homedir(), ".buglens", "history.json");
  } catch {
    return join(process.cwd(), ".buglens", "history.json");
  }
}

function ensureDir(path: string): void {
  try {
    const dir = join(path, "..");
    mkdirSync(dir, { recursive: true });
  } catch {}
}

export function loadHistory(): HistoryEntry[] {
  const p = historyPath();
  if (!existsSync(p)) return [];
  try {
    const raw = readFileSync(p, "utf8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as HistoryEntry[];
    if (parsed && Array.isArray(parsed.entries)) return parsed.entries as HistoryEntry[];
    return [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]): void {
  const p = historyPath();
  ensureDir(p);
  // No secrets, only metadata
  const bounded = entries.slice(-MAX_ENTRIES);
  writeFileSync(p, JSON.stringify(bounded, null, 2), "utf8");
}

export function addHistory(entry: Omit<HistoryEntry, "timestamp"> & { timestamp?: string }): HistoryEntry {
  const full: HistoryEntry = {
    timestamp: entry.timestamp ?? new Date().toISOString(),
    project: entry.project ?? basename(entry.root),
    root: entry.root,
    files: entry.files,
    findings: entry.findings,
    critical: entry.critical,
    high: entry.high,
    medium: entry.medium,
    low: entry.low,
    info: entry.info,
    health: entry.health,
    durationMs: entry.durationMs,
    languages: entry.languages ?? [],
  };
  const all = loadHistory();
  all.push(full);
  saveHistory(all);
  return full;
}

export function clearHistory(): void {
  saveHistory([]);
}

export function getHistoryPath(): string {
  return historyPath();
}
