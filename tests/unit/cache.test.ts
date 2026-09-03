import { describe, it, expect } from "vitest";
import { hashContent, loadCache, saveCache, getCached, setCached, clearCache } from "../../src/core/cache/index.js";
import { resolve } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("cache", () => {
  it("hash is deterministic", () => {
    expect(hashContent("hello")).toBe(hashContent("hello"));
    expect(hashContent("hello")).not.toBe(hashContent("world"));
  });

  it("save and load roundtrip", () => {
    const dir = mkdtempSync(join(tmpdir(), "buglens-cache-"));
    try {
      const store = loadCache(dir);
      expect(store.entries).toEqual({});
      setCached(store, "a.js", "abc123", [{ id: "SEC-001" } as any], "cfg123", Date.now());
      saveCache(dir, store);
      const loaded = loadCache(dir);
      const cached = getCached(loaded, "a.js", "abc123", "cfg123");
      expect(cached).toHaveLength(1);
      expect(getCached(loaded, "a.js", "wrong", "cfg123")).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("clearCache empties store", () => {
    const dir = mkdtempSync(join(tmpdir(), "buglens-cache-"));
    try {
      const store = loadCache(dir);
      setCached(store, "a.js", "h", [], "cfg", Date.now());
      saveCache(dir, store);
      clearCache(dir);
      const after = loadCache(dir);
      expect(Object.keys(after.entries)).toHaveLength(0);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
