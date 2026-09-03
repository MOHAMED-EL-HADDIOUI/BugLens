import { describe, it, expect } from "vitest";
import { scanProject } from "../../src/core/scanner/scan.js";
import { generateFixes } from "../../src/fixes/index.js";
import { resolve } from "node:path";

describe("fixes", () => {
  it("generates patches for vulnerable-js", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-js"), useCache: false });
    const fixRes = await generateFixes({ root: resolve("tests/fixtures/vulnerable-js"), findings: res.findings });
    expect(fixRes.patches.length).toBeGreaterThan(0);
    expect(fixRes.patches[0].diff).toContain("--- a/");
    expect(fixRes.patches[0].explanation).toBeTruthy();
  });

  it("no patches for clean", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/clean-js"), useCache: false });
    const fixRes = await generateFixes({ root: resolve("tests/fixtures/clean-js"), findings: res.findings });
    expect(fixRes.patches.length).toBe(0);
  });
});
