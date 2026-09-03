import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import type { Finding } from "../findings/types.js";

export interface CacheEntry {
  hash: string;
  findings: Finding[];
  mtimeMs: number;
  version: string;
}

export interface CacheStore {
  version: string;
  entries: Record<string, CacheEntry>; // key: relPath
}

const CACHE_VERSION = "0.1.0";
const CACHE_FILE = ".buglens/cache/cache.json";

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}

export function hashConfig(config: unknown): string {
  return createHash("sha256").update(JSON.stringify(config)).digest("hex").slice(0, 8);
}

function cachePath(root: string): string {
  return join(root, CACHE_FILE);
}

export function loadCache(root: string): CacheStore {
  const p = cachePath(root);
  if (!existsSync(p)) return { version: CACHE_VERSION, entries: {} };
  try {
    const raw = readFileSync(p, "utf8");
    const parsed = JSON.parse(raw) as CacheStore;
    if (parsed.version !== CACHE_VERSION) return { version: CACHE_VERSION, entries: {} };
    return parsed;
  } catch {
    return { version: CACHE_VERSION, entries: {} };
  }
}

export function saveCache(root: string, store: CacheStore): void {
  const p = cachePath(root);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(store, null, 2), "utf8");
}

export function getCached(findingsCache: CacheStore, relPath: string, hash: string, configHash: string): Finding[] | null {
  const e = findingsCache.entries[relPath];
  if (!e) return null;
  if (e.hash !== hash) return null;
  // also check config version via entry version includes configHash? We store version as CACHE_VERSION+configHash
  // For now check e.version ends with configHash or equals configHash
  if (e.version !== `${CACHE_VERSION}:${configHash}` && e.version !== CACHE_VERSION) {
    // if config changed, invalidate
    // we stored version as CACHE_VERSION:configHash after fix
    if (!e.version.includes(configHash)) return null;
  }
  return e.findings;
}

export function setCached(store: CacheStore, relPath: string, hash: string, findings: Finding[], configHash: string, mtimeMs: number): void {
  store.entries[relPath] = { hash, findings, mtimeMs, version: `${CACHE_VERSION}:${configHash}` };
}

export function clearCache(root: string): void {
  const p = cachePath(root);
  if (existsSync(p)) {
    try { writeFileSync(p, JSON.stringify({ version: CACHE_VERSION, entries: {} }, null, 2)); } catch {}
  }
}

export function cacheStats(store: CacheStore): { entries: number } {
  return { entries: Object.keys(store.entries).length };
}
