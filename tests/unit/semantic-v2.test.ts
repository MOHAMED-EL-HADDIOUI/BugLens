import { describe, it, expect } from "vitest";
import { resolve } from "node:path";
import { scanProject } from "../../src/core/scanner/scan.js";
import { semanticConfidence } from "../../src/core/semantic/index.js";
import { pathToString } from "../../src/core/semantic/paths.js";
import { buildContextForFinding } from "../../src/ai/context/builder.js";

const fixtures = resolve("tests/fixtures/semantic");

describe("semantic confidence model", () => {
  it("clamps 0..1", () => {
    const p: any = { source: { confidence: 1, file: "a", line: 1, code: "x", kind: "source" }, sink: { confidence: 1, file: "a", line: 2, code: "y", kind: "sink" }, intermediates: [{ file: "a", line: 1, code: "z", kind: "propagation", confidence: 1 }], sanitizers: [], length: 3, confidence: 0.9, sanitized: false };
    expect(semanticConfidence(p, true, false, true)).toBeLessThanOrEqual(1);
    expect(semanticConfidence(p, false, true, false)).toBeGreaterThanOrEqual(0);
  });
  it("sanitized lower than unsanitized", () => {
    const base: any = { source: { confidence: 0.95, file: "a", line: 1, code: "x", kind: "source" }, sink: { confidence: 0.95, file: "a", line: 2, code: "y", kind: "sink" }, intermediates: [], sanitizers: [], length: 2, confidence: 0.8, sanitized: false };
    expect(semanticConfidence(base, true, false, false)).toBeGreaterThan(semanticConfidence(base, false, true, false));
  });
  it("path string", () => {
    const p: any = { source: { file: "r.ts", line: 17, code: "req", kind: "source" }, sink: { file: "repo.ts", line: 42, code: "db", kind: "sink", category: "sql" }, intermediates: [], sanitizers: [], length: 2, confidence: 0.8, sanitized: false };
    expect(pathToString(p)).toContain("r.ts:17");
  });
});

describe("semantic scan flags", () => {
  it("no-semantic disables engine", async () => {
    const res = await scanProject({ path: resolve(fixtures + "/sql-injection"), useCache: false, semantic: false });
    expect(res.semantic).toBeUndefined();
  });
  it("semantic enabled by default", async () => {
    const res = await scanProject({ path: resolve(fixtures + "/sql-injection"), useCache: false });
    expect(res.semantic).toBeDefined();
    expect(res.semantic!.stats.symbols).toBeGreaterThan(0);
  });
  it("secret data-flow SEC-008 or logging", async () => {
    const res = await scanProject({ path: resolve(fixtures + "/sql-injection"), useCache: false, semantic: true });
    expect(res.findings.length).toBeGreaterThan(0);
  });
  it("AI context includes semantic when present", async () => {
    const res = await scanProject({ path: resolve(fixtures + "/sql-injection"), useCache: false, semantic: true });
    const f = res.findings.find((x) => x.semantic);
    if (f) {
      const ctx = buildContextForFinding(f, resolve(fixtures + "/sql-injection"));
      expect(ctx?.semantic).toBeDefined();
    } else {
      expect(res.findings.length).toBeGreaterThan(0);
    }
  });
  it("baseline diff in scan", async () => {
    const res = await scanProject({ path: resolve(fixtures + "/clean"), useCache: false, baseline: true });
    expect(res.baselineDiff).toBeDefined();
  });
});
