import chalk from "chalk";
import type { ScanResult } from "../core/scanner/scan.js";
import type { Finding, Severity } from "../core/findings/types.js";

const sevColor: Record<Severity, (s: string) => string> = {
  critical: chalk.bgRed.white.bold,
  high: chalk.red.bold,
  medium: chalk.yellow.bold,
  low: chalk.cyan,
  info: chalk.gray,
};

const sevLabel = (s: Severity) => sevColor[s](` ${s.toUpperCase().padEnd(8)} `);

export function renderTerminal(result: ScanResult, opts: { verbose?: boolean } = {}): string {
  const lines: string[] = [];
  lines.push(chalk.bold("BugLens"));
  lines.push(chalk.dim("─".repeat(48)));
  lines.push(`Repository: ${chalk.bold(result.root)}`);
  let extra = "";
  if (result.cacheHit) extra += chalk.dim(`  cache ${result.cacheHit}`);
  if (result.gitFiltered) extra += chalk.dim("  git filtered");
  if (result.aiEnabled) extra += chalk.dim(`  AI ${result.aiFiltered ? `filtered ${result.aiFiltered}` : "ON"}`);
  lines.push(`Files scanned: ${result.filesScanned}  Languages: ${result.languages.join(", ") || "—"}  Duration: ${(result.durationMs / 1000).toFixed(2)}s${extra}`);
  if (result.configPath) lines.push(chalk.dim(`Config: ${result.configPath}`));
  lines.push("");
  const h = result.health;
  const healthColor = h.overall >= 80 ? chalk.green : h.overall >= 50 ? chalk.yellow : chalk.red;
  lines.push(`Health Score: ${healthColor.bold(String(h.overall) + "/100")}  ${chalk.dim(h.details)}`);
  if (result.architecture) {
    lines.push(chalk.bold("Architecture: ") + chalk.dim(`${result.architecture.health}/100 — ${result.architecture.modules.length} modules, ${result.architecture.stats.circularCount} circular, ${result.architecture.hotspots.slice(0, 2).map((h) => `${h.file}(${h.imports})`).join(", ")}`));
    if (result.architecture.circularDependencies.length) {
      for (const c of result.architecture.circularDependencies.slice(0, 2)) {
        lines.push(chalk.yellow(`  ↻ ${c.join(" → ")}`));
      }
    }
    if (result.architecture.layerViolations.length) {
      lines.push(chalk.yellow(`  ⚠ ${result.architecture.layerViolations[0]}`));
    }
  }
  // Privacy & AI display (vision §18)
  if (result.aiEnabled) {
    lines.push(chalk.dim(`AI Analysis: ON  Provider: ${(result as any).aiProvider ?? "openai"}  Files sent: ${Math.min(15, result.findings.length)}  Secrets redacted: ${(result as any).secretsRedacted ?? 0}`));
  } else {
    lines.push(chalk.dim(`AI Analysis: OFF  (use --ai to enable, --no-ai to explicitly disable)`));
  }
  // Test-aware display (vision §13)
  if (result.tests) {
    const t = result.tests;
    if (t.count === 0) {
      lines.push(chalk.yellow(`Tests: none detected — coverage unknown`));
    } else {
      lines.push(chalk.dim(`Tests: ${t.count} files · ${t.frameworks.join(", ") || "generic"}`));
    }
  }
  lines.push("");

  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of result.findings) counts[f.severity]++;

  lines.push(chalk.bold("Findings"));
  lines.push(chalk.dim("─".repeat(48)));
  const total = result.findings.length;
  if (total === 0) {
    lines.push(chalk.green("✓ No findings — clean!"));
  } else {
    lines.push(`${sevColor.critical(String(counts.critical).padStart(2))} critical  ${sevColor.high(String(counts.high).padStart(2))} high  ${chalk.yellow(String(counts.medium).padStart(2))} medium  ${chalk.cyan(String(counts.low).padStart(2))} low  ${chalk.gray(String(counts.info).padStart(2))} info  (${total} total)`);
    lines.push("");
    // group by severity
    const order: Severity[] = ["critical", "high", "medium", "low", "info"];
    for (const sev of order) {
      const group = result.findings.filter((f) => f.severity === sev);
      if (!group.length) continue;
      lines.push(chalk.bold.underline(sev.toUpperCase()));
      lines.push("");
      for (const f of group) {
        lines.push(`${sevLabel(f.severity)} ${chalk.bold(`[${f.id}]`)} ${f.title}`);
        lines.push(chalk.dim(`  ${f.file}:${f.line}`) + `  Confidence: ${chalk.bold(Math.round(f.confidence * 100) + "%")}  ${chalk.dim(f.detectors.join(","))}`);
        if (f.code) {
          const codeLine = f.code.split("\n")[0]?.slice(0, 120) ?? "";
          lines.push(chalk.dim("  │ ") + codeLine);
        }
        lines.push(`  ${f.description}`);
        if (f.impact) lines.push(chalk.dim(`  Impact: `) + f.impact);
        if (f.recommendation) lines.push(chalk.dim(`  Fix: `) + f.recommendation);
        if (opts.verbose && f.evidence.length) {
          lines.push(chalk.dim(`  Evidence: ${f.evidence.join("; ")}`));
        }
        lines.push("");
      }
    }
  }
  lines.push(chalk.dim("─".repeat(48)));
  if (total > 0) lines.push(chalk.dim(`Run with --format json|sarif for machine output, or buglens explain <file>:<line> for details.`));
  return lines.join("\n");
}
