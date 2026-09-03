import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";

export interface SemanticCacheEntry {
  hash: string;
  symbols: any[];
  callEdges: any[];
  paths: any[];
  timestamp: number;
}

export interface SemanticCacheStore {
  version: string;
  entries: Record<string, SemanticCacheEntry>;
}

const VERSION = "semantic-v1";
const PATH = ".buglens/cache/semantic.json";

export function semanticHash(content: string, configHash: string): string {
  return createHash("sha256").update(content + configHash).digest("hex").slice(0, 16);
}

function cachePath(root: string): string {
  return join(root, PATH);
}

export function loadSemanticCache(root: string): SemanticCacheStore {
  const p = cachePath(root);
  if (!existsSync(p)) return { version: VERSION, entries: {} };
  try {
    const raw = readFileSync(p, "utf8");
    const parsed = JSON.parse(raw) as SemanticCacheStore;
    if (parsed.version !== VERSION) return { version: VERSION, entries: {} };
    return parsed;
  } catch {
    return { version: VERSION, entries: {} };
  }
}

export function saveSemanticCache(root: string, store: SemanticCacheStore): void {
  const p = cachePath(root);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(store, null, 2), "utf8");
}

export function getSemanticCached(
  store: SemanticCacheStore,
  relPath: string,
  hash: string
): SemanticCacheEntry | null {
  const e = store.entries[relPath];
  if (!e || e.hash !== hash) return null;
  return e;
}

export function setSemanticCached(
  store: SemanticCacheStore,
  relPath: string,
  hash: string,
  data: Omit<SemanticCacheEntry, "hash" | "timestamp">
): void {
  store.entries[relPath] = { hash, ...data, timestamp: Date.now() };
}
