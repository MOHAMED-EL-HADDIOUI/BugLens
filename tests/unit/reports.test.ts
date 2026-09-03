import { describe, it, expect } from "vitest";
import { scanProject } from "../../src/core/scanner/scan.js";
import { toHtml } from "../../src/reports/html.js";
import { toMarkdown } from "../../src/reports/markdown.js";
import { toSarif } from "../../src/reports/sarif.js";
import { resolve } from "node:path";

describe("reports", () => {
  it("html contains findings", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-js"), useCache: false });
    const html = toHtml(res);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain(res.findings[0].id);
    expect(html).toContain("BugLens Report");
  });

  it("markdown is valid", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-js"), useCache: false });
    const md = toMarkdown(res);
    expect(md).toContain("# BugLens Report");
    expect(md).toContain(res.findings[0].title);
  });

  it("sarif has results", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-js"), useCache: false });
    const sarif = JSON.parse(toSarif(res));
    expect(sarif.runs[0].results.length).toBe(res.findings.length);
  });
});
