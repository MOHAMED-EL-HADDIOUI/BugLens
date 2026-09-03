import { describe, it, expect } from "vitest";
import { scanProject } from "../../src/core/scanner/scan.js";
import { resolve } from "node:path";

const fixtures = resolve("tests/fixtures");

describe("scanner integration", () => {
  it("detects vulnerabilities in vulnerable-js (high confidence, accurate lines)", async () => {
    const res = await scanProject({ path: resolve(fixtures, "vulnerable-js") });
    expect(res.filesScanned).toBe(1);
    expect(res.findings.length).toBeGreaterThan(8);
    // hardcoded secret at line 4
    const sec001 = res.findings.find((f) => f.id === "SEC-001");
    expect(sec001).toBeDefined();
    expect(sec001!.line).toBe(4);
    // SQL injection at 10 and 16
    const sql = res.findings.filter((f) => f.id === "SEC-002");
    expect(sql.length).toBeGreaterThanOrEqual(2);
    // XSS
    expect(res.findings.some((f) => f.id === "SEC-003")).toBe(true);
    // command injection
    expect(res.findings.some((f) => f.id === "SEC-004")).toBe(true);
    // eval
    expect(res.findings.filter((f) => f.id === "SEC-005").length).toBe(2);
  });

  it("flags Python vulnerabilities and respects line numbers", async () => {
    const res = await scanProject({ path: resolve(fixtures, "vulnerable-py") });
    expect(res.findings.some((f) => f.id === "SEC-PY-001" && f.line === 3)).toBe(true);
    expect(res.findings.some((f) => f.id === "SEC-PY-002")).toBe(true);
    expect(res.findings.some((f) => f.id === "SEC-PY-004")).toBe(true);
  });

  it("clean fixture yields 0 findings (low FP)", async () => {
    const res = await scanProject({ path: resolve(fixtures, "clean-js") });
    expect(res.findings.length).toBe(0);
    expect(res.health.overall).toBeGreaterThan(90);
  });

  it("severity filter works", async () => {
    const all = await scanProject({ path: resolve(fixtures, "vulnerable-js"), severityMin: "low" });
    const highOnly = await scanProject({ path: resolve(fixtures, "vulnerable-js"), severityMin: "high" });
    expect(highOnly.findings.length).toBeLessThan(all.findings.length);
    expect(highOnly.findings.every((f) => ["critical", "high"].includes(f.severity))).toBe(true);
  });

  it("language filter works", async () => {
    const pyOnly = await scanProject({ path: resolve("tests/fixtures"), language: "python" });
    expect(pyOnly.findings.every((f) => f.language === "python")).toBe(true);
  });

  it("produces health score", async () => {
    const vuln = await scanProject({ path: resolve(fixtures, "vulnerable-js") });
    const clean = await scanProject({ path: resolve(fixtures, "clean-js") });
    expect(vuln.health.overall).toBeLessThan(clean.health.overall);
    expect(vuln.health.security).toBeLessThan(100);
  });

  it("outputs valid JSON shape", async () => {
    const res = await scanProject({ path: resolve(fixtures, "clean-js") });
    // simulate toJson
    const { toJson } = await import("../../src/reports/json.js");
    const txt = toJson(res);
    const parsed = JSON.parse(txt);
    expect(parsed.findings).toBeDefined();
    expect(parsed.health).toBeDefined();
  });

  it("outputs valid SARIF", async () => {
    const res = await scanProject({ path: resolve(fixtures, "vulnerable-js") });
    const { toSarif } = await import("../../src/reports/sarif.js");
    const txt = toSarif(res);
    const parsed = JSON.parse(txt);
    expect(parsed.version).toBe("2.1.0");
    expect(parsed.runs[0].results.length).toBe(res.findings.length);
  });
});
