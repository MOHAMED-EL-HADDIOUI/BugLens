import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Finding } from "../core/findings/types.js";
import { generateHeuristicFix, generateFixWithAI } from "./generator.js";
import { validateSyntax } from "./validator.js";
import { scanProject } from "../core/scanner/scan.js";
import type { AIReasoningEngine } from "../ai/reasoning.js";

export interface FixOptions {
  root: string;
  findings: Finding[];
  allFiles?: { relPath: string; absPath: string; language: string }[];
  aiEngine?: AIReasoningEngine | null;
  requireConfirmation?: boolean;
}

export interface FixResult {
  patches: { file: string; diff: string; modified: string; explanation: string; risk: string; finding: Finding }[];
  applied: boolean;
  reScanFindings?: number;
  blocked?: boolean;
}

export async function generateFixes(opts: FixOptions): Promise<FixResult> {
  const patches: FixResult["patches"] = [];

  for (const finding of opts.findings) {
    if (finding.confidence < 0.7) continue;
    if (finding.category === "quality" && finding.severity === "low") continue;

    const fileEntry = opts.allFiles?.find((f) => f.relPath === finding.file);
    const abs = fileEntry?.absPath ?? resolve(opts.root, finding.file);
    let code: string;
    try { code = readFileSync(abs, "utf8"); } catch { continue; }

    let aiFix: { fix: string; explanation: string } | null = null;
    if (opts.aiEngine?.isEnabled()) {
      try { aiFix = await opts.aiEngine.generateFix(finding, opts.root); } catch {}
    }

    const patch = await generateFixWithAI(finding, code, aiFix);
    if (!patch) continue;

    // validate syntax via tree-sitter if possible
    const lang = fileEntry?.language ?? finding.language ?? "javascript";
    const { validateSyntax } = await import("./validator.js");
    const validation = await validateSyntax(finding.file, patch.modified, lang);
    if (!validation.ok) {
      // skip patches that break syntax
      continue;
    }

    patches.push({ file: finding.file, diff: patch.diff, explanation: patch.explanation, risk: patch.risk, finding, modified: (patch as any).modified });
  }

  const seen = new Set<string>();
  const deduped = patches.filter((p) => {
    const k = `${p.file}:${p.finding.id}:${p.finding.line}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  return { patches: deduped as any, applied: false };
}

export async function applyPatchesAndValidate(
  patches: FixResult["patches"],
  root: string,
  originalFindingsCount: number
): Promise<{ ok: boolean; reason?: string; newFindings?: number; testsPassed?: boolean }> {
  const { execSync } = await import("node:child_process");
  const { detectTests, findRelatedTests } = await import("../core/test-detector.js");

  // Backup originals
  const backups = new Map<string, string>();
  for (const p of patches) {
    const abs = resolve(root, p.file);
    try {
      const orig = readFileSync(abs, "utf8");
      backups.set(abs, orig);
      writeFileSync(abs, p.modified, "utf8");
    } catch {}
  }

  // 1. Validate syntax already done, now test-aware: find related tests and run
  let testsPassed: boolean | undefined = undefined;
  try {
    const testInfo = await detectTests(root);
    if (testInfo.count > 0) {
      for (const p of patches) {
        const related = findRelatedTests(p.file, testInfo.testFiles);
        if (related.length === 0) continue;
        // Try to run relevant tests: heuristic based on framework
        const isNode = testInfo.frameworks.includes("Jest") || testInfo.frameworks.includes("Vitest") || testInfo.frameworks.includes("Generic");
        const isPy = testInfo.frameworks.includes("Pytest");
        try {
          if (isNode) {
            // run vitest/jest on related file if exists, else generic npm test
            const cmd = related[0] ? `npx vitest run ${related[0]} --run` : `npm test`;
            execSync(cmd, { cwd: root, stdio: "ignore", timeout: 15000 });
            testsPassed = true;
          } else if (isPy) {
            execSync(`pytest ${related[0]} -q`, { cwd: root, stdio: "ignore", timeout: 15000 });
            testsPassed = true;
          }
        } catch {
          testsPassed = false;
          // rollback on test failure
          for (const [abs, orig] of backups) writeFileSync(abs, orig, "utf8");
          return { ok: false, reason: "Relevant tests failed", testsPassed: false };
        }
      }
    }
  } catch {}

  // 2. Re-scan gate: ensure no new critical/high
  try {
    const { scanProject } = await import("../core/scanner/scan.js");
    const res = await scanProject({ path: root, useCache: false });
    const blocking = res.findings.filter((f) => f.severity === "critical" || f.severity === "high");
    if (blocking.length > originalFindingsCount) {
      // rollback
      for (const [abs, orig] of backups) writeFileSync(abs, orig, "utf8");
      return { ok: false, reason: `New high-severity findings after fix (${blocking.length} > ${originalFindingsCount})`, newFindings: blocking.length };
    }
    return { ok: true, newFindings: blocking.length, testsPassed };
  } catch (e) {
    // rollback on error
    for (const [abs, orig] of backups) writeFileSync(abs, orig, "utf8");
    return { ok: false, reason: String(e) };
  }
}
