import { describe, it, expect } from "vitest";
import { scanProject } from "../../src/core/scanner/scan.js";
import { resolve } from "node:path";

describe("multi-language", () => {
  it("scans java", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-java"), useCache: false });
    expect(res.findings.length).toBeGreaterThan(0);
    expect(res.languages).toContain("java");
  });
  it("scans go", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-go"), useCache: false });
    expect(res.findings.some((f) => f.id === "SEC-GEN-001")).toBe(true);
  });
  it("scans rust", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-rs"), useCache: false });
    expect(res.findings.length).toBeGreaterThan(0);
  });
  it("scans php", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-php"), useCache: false });
    expect(res.findings.length).toBeGreaterThan(0);
  });
  it("scans all fixtures together", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures"), useCache: false });
    expect(res.languages.length).toBeGreaterThanOrEqual(5);
    expect(res.findings.length).toBeGreaterThan(10);
  });
});
