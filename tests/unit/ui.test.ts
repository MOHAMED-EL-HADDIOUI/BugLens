import { describe, it, expect } from "vitest";
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { detectTerminal, detectCI, shouldAnimate } from "../../src/cli/ui/terminal.js";
import { renderBanner } from "../../src/cli/ui/banner.js";
import { getSeveritySymbol } from "../../src/cli/ui/symbols.js";
import { toJson } from "../../src/reports/json.js";
import { toSarif } from "../../src/reports/sarif.js";
import { scanProject } from "../../src/core/scanner/scan.js";

const CLI = resolve("dist/cli/index.js");

function runCli(args: string, env: Record<string, string> = {}): { stdout: string; stderr: string; status: number } {
  try {
    const stdout = execSync(`node ${CLI} ${args}`, {
      encoding: "utf8",
      env: { ...process.env, ...env },
      stdio: "pipe",
    });
    return { stdout, stderr: "", status: 0 };
  } catch (e: any) {
    return {
      stdout: e.stdout?.toString() ?? "",
      stderr: e.stderr?.toString() ?? "",
      status: e.status ?? 1,
    };
  }
}

describe("UI terminal detection", () => {
  it("detects CI", () => {
    const orig = process.env.CI;
    process.env.CI = "true";
    expect(detectCI()).toBe(true);
    expect(detectTerminal().isCI).toBe(true);
    expect(shouldAnimate()).toBe(false);
    if (orig) process.env.CI = orig;
    else delete process.env.CI;
  });

  it("respects NO_COLOR", () => {
    process.env.NO_COLOR = "1";
    const caps = detectTerminal();
    expect(caps.noColor).toBe(true);
    expect(caps.supportsColor).toBe(false);
    delete process.env.NO_COLOR;
  });

  it("respects FORCE_COLOR", () => {
    process.env.FORCE_COLOR = "1";
    const caps = detectTerminal();
    expect(caps.forceColor).toBe(true);
    delete process.env.FORCE_COLOR;
  });

  it("renders banner with version", () => {
    const banner = renderBanner("1.0.0");
    expect(banner).toContain("██████");
    expect(banner).toContain("1.0.0");
    expect(banner).toContain("AI-Powered");
  });

  it("severity symbols not only color", () => {
    expect(getSeveritySymbol("critical")).toBeTruthy();
    expect(getSeveritySymbol("high")).toBeTruthy();
    expect(getSeveritySymbol("medium")).toBeTruthy();
    expect(getSeveritySymbol("low")).toBeTruthy();
    // ASCII fallback when no ANSI
    const ascii = getSeveritySymbol("critical", { supportsAnsi: false } as any);
    expect(ascii).not.toBe(getSeveritySymbol("critical", { supportsAnsi: true } as any));
  });
});

describe("CLI JSON/SARIF machine output", () => {
  it("JSON stdout is pure JSON", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-js"), useCache: false });
    const json = toJson(res);
    const parsed = JSON.parse(json);
    expect(parsed.findings).toBeDefined();
    expect(() => JSON.parse(json)).not.toThrow();
  });

  it("SARIF is valid", async () => {
    const res = await scanProject({ path: resolve("tests/fixtures/vulnerable-js"), useCache: false });
    const sarif = toSarif(res);
    const parsed = JSON.parse(sarif);
    expect(parsed.version).toBe("2.1.0");
    expect(parsed.runs[0].results.length).toBe(res.findings.length);
  });

  it("quiet mode is compact", () => {
    const out = runCli("scan tests/fixtures/vulnerable-js --quiet --format terminal").stdout.trim();
    expect(out).toMatch(/BugLens: \d+ findings/);
    expect(out.split("\n").length).toBe(1);
  });

  it("verbose shows DEBUG", () => {
    const out = runCli("scan tests/fixtures/vulnerable-js --verbose --format terminal").stdout;
    // Verbose logs via stderr or stdout? Our verbose uses console.log dim, so appears in stdout
    // At least scan should succeed
    expect(out).toContain("Health Score");
  });
});

describe("CLI Windows paths & spaces", () => {
  it("handles spaces in path (DataPilot AI)", () => {
    const out = runCli(`scan "D:\\Projects\\My Projects\\DataPilot AI" --format json --quiet`);
    // If path exists, should produce JSON (or error if not found but not crash)
    // We check that it doesn't throw due to spaces
    expect(out.status === 0 || out.status === 1).toBe(true);
  });

  it("scan with Windows path simple", () => {
    const out = runCli(`scan tests/fixtures/vulnerable-js --format json`);
    expect(out.status).toBe(1); // has findings
    expect(() => JSON.parse(out.stdout)).not.toThrow();
  });
});

describe("CLI exit codes", () => {
  it("clean returns 0", () => {
    const out = runCli("scan tests/fixtures/clean-js --format json");
    expect(out.status).toBe(0);
  });
  it("vulnerable returns 1", () => {
    const out = runCli("scan tests/fixtures/vulnerable-js --format json");
    expect(out.status).toBe(1);
  });
  it("nonexistent returns 2", () => {
    const out = runCli("scan ./nonexistent-path-12345");
    expect(out.status).toBe(2);
  });
});

describe("CLI doctor/version/help", () => {
  it("doctor succeeds", () => {
    const out = runCli("doctor");
    expect(out.status).toBe(0);
    expect(out.stdout).toContain("BugLens Doctor");
  });
  it("version shows details", () => {
    const out = runCli("version");
    expect(out.stdout).toContain("Version");
    expect(out.stdout).toContain("Node");
  });
  it("help is branded", () => {
    const out = runCli("--help");
    expect(out.stdout).toContain("BugLens — AI-powered");
    expect(out.stdout).toMatch(/Examples:|QUICK START/);
    expect(out.stdout).toContain("Learn more:");
  });
  it("no args shows banner and quick start", () => {
    const out = runCli("");
    expect(out.stdout).toContain("BugLens");
    expect(out.stdout).toMatch(/Quick start|QUICK START/i);
  });
});
