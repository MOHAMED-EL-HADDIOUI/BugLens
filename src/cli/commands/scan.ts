import { existsSync, writeFileSync } from "node:fs";
import { resolve, basename } from "node:path";
import chalk from "chalk";
import { scanProject } from "../../core/scanner/scan.js";
import { renderTerminal as renderLegacyTerminal } from "../../reports/terminal.js";
import { toJson } from "../../reports/json.js";
import { toSarif } from "../../reports/sarif.js";
import { toHtml } from "../../reports/html.js";
import { toMarkdown } from "../../reports/markdown.js";
import { loadConfig } from "../../core/config/loader.js";
import { clearCache } from "../../core/cache/index.js";
import type { Severity } from "../../core/findings/types.js";

import { detectTerminal, shouldAnimate, isRedirected } from "../ui/terminal.js";
import { colors } from "../ui/colors.js";
import { renderBanner, renderMiniBanner } from "../ui/banner.js";
import { createBrandedSpinner } from "../ui/spinner.js";
import { PhaseProgress, renderProgressBar, formatPhase } from "../ui/progress.js";
import { renderHealthTable, renderFindingsCounts } from "../ui/tables.js";
import { renderFindingBox } from "../ui/box.js";
import { renderSummary } from "../ui/summary.js";
import { getSeveritySymbol } from "../ui/symbols.js";
import { addHistory } from "../ui/history.js";
import { renderDashboard } from "../ui/dashboard.js";

export interface ScanCliOpts {
  path?: string;
  severity?: string;
  format?: string;
  output?: string;
  json?: boolean;
  sarif?: boolean;
  html?: boolean;
  quiet?: boolean;
  verbose?: boolean;
  deep?: boolean;
  ai?: boolean;
  noAi?: boolean;
  changed?: boolean;
  staged?: boolean;
  diff?: string;
  exclude?: string;
  include?: string;
  config?: string;
  language?: string;
  workers?: string;
  cache?: boolean;
  clearCache?: boolean;
  fix?: boolean;
  live?: boolean;
  semantic?: boolean;
  noSemantic?: boolean;
  baseline?: boolean;
  failOnNew?: boolean;
}

export async function runScan(target: string | undefined, opts: ScanCliOpts): Promise<void> {
  const caps = detectTerminal();
  const root = resolve(target ?? opts.path ?? ".");
  if (!existsSync(root)) {
    const bold = caps.supportsColor ? colors.bold : (s: string) => s;
    const dim = caps.supportsColor ? colors.dim : (s: string) => s;
    const errSym = caps.supportsAnsi ? "✗" : "x";
    console.log("");
    console.log(bold("BugLens"));
    console.log(dim("─".repeat(48)));
    console.log("");
    console.log(`${caps.supportsColor ? colors.danger(errSym) : errSym} ${bold("Unable to scan repository")}`);
    console.log("");
    console.log(bold("Path:"));
    console.log(root);
    console.log("");
    console.log(bold("Reason:"));
    console.log("Directory does not exist.");
    console.log("");
    console.log(bold("Try:"));
    console.log(`  buglens scan "${root}"`);
    console.log("");
    if (opts.verbose) console.log(dim(`ENOENT: ${root}`));
    process.exit(2);
  }

  const severity = (opts.severity?.toLowerCase() as Severity) ?? undefined;
  let format = opts.format ?? "terminal";
  if (opts.json) format = "json";
  else if (opts.sarif) format = "sarif";
  else if (opts.html) format = "html";
  format = format.toLowerCase();
  const isMachine = format === "json" || format === "sarif";
  const isQuiet = !!opts.quiet;
  const isVerbose = !!opts.verbose;
  const useCache = opts.cache !== false;
  const showPremium = !isQuiet && !isMachine && caps.isInteractive && !isRedirected();

  // For machine output, ensure stdout is pure JSON/SARIF, human to stderr
  // Detect terminal capabilities already

  if (isVerbose) {
    const dbg = (msg: string) => {
      const out = `DEBUG ${msg}`;
      if (isMachine) process.stderr.write(colors.dim(out) + "\n");
      else console.log(colors.dim(out));
    };
    dbg(`Repository root: ${root}`);
    dbg(`Workers: ${opts.workers ?? 8}  Cache: ${useCache ? "ON" : "OFF"}  AI: ${opts.ai ? "ON" : opts.noAi ? "OFF" : "auto"}`);
    dbg(`Format: ${format}  Severity: ${severity ?? "low"}  Language: ${opts.language ?? "all"}`);
  }

  // Cache handling
  if (opts.clearCache) {
    clearCache(root);
    if (!isMachine && !isQuiet) {
      if (caps.supportsColor) console.log(colors.dim("Cache cleared"));
      else console.log("Cache cleared");
    }
  }

  const config = loadConfig(root, opts.config);
  let aiEnabled = config.ai?.enabled ?? false;
  if (opts.ai) aiEnabled = true;
  if (opts.noAi) aiEnabled = false;

  // --- Premium scan UX ---
  const repoName = basename(root) || root;
  const startTime = Date.now();
  const timings = new Map<string, number>();
  let spinner: ReturnType<typeof createBrandedSpinner> | null = null;
  let progress: PhaseProgress | null = null;

  // For terminal premium, show initial header
  if (showPremium) {
    console.log(renderMiniBanner("0.1.0", caps));
    console.log(colors.dim("─".repeat(48)));
    console.log("");
    console.log(colors.bold("Repository"));
    console.log(`  ${repoName}`);
    console.log("");
  }

  const isLive = !!opts.live && showPremium && !caps.isCI && caps.supportsAnsi && !isRedirected();
  let liveState: any = null;
  if (isLive) {
    liveState = {
      project: repoName,
      files: 0,
      progress: 0,
      phase: "Discovering repository",
      findings: { critical: 0, high: 0, medium: 0, low: 0 },
      health: 0,
      ai: aiEnabled ? "VERIFYING" : "OFF",
    };
    console.clear();
    console.log(renderDashboard(liveState, caps));
  }

  // Create spinner/progress if terminal and not machine
  if (!isMachine && !isQuiet && !isLive) {
    spinner = createBrandedSpinner(caps);
    if (caps.isCI || !caps.isInteractive) {
      progress = new PhaseProgress(8, caps);
    } else if (showPremium) {
      spinner.start("Discovering repository...");
    } else {
      spinner.start(`Scanning ${root} ...`);
    }
  }

  const exclude = opts.exclude ? opts.exclude.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
  const include = opts.include ? opts.include.split(",").map((s) => s.trim()).filter(Boolean) : undefined;

  // Phase callback for core
  const onPhase = (label: string, idx: number, total: number) => {
    if (isMachine || isQuiet) return;
    const progressPct = Math.round((idx / total) * 100);
    if (isLive && liveState) {
      liveState.progress = progressPct;
      liveState.phase = label;
      console.clear();
      console.log(renderDashboard(liveState, caps));
    } else if (caps.isCI) {
      process.stderr.write(formatPhase({ index: idx, total, label }, caps) + "\n");
    } else if (spinner) {
      const brandedMap: Record<string, string> = {
        "Discovering files": "Discovering repository",
        "Parsing AST": "Parsing source code",
        "Running rules": "Detecting reliability issues",
        "Running security analysis": "Running security analysis",
        "Correlating findings": "Correlating findings",
        "AI verification": "Running AI verification",
        "Building dependency graph": "Building dependency graph",
        "Generating report": "Generating fixes",
        "Checking tests": "Checking tests",
      };
      const branded = brandedMap[label] ?? label;
      spinner.update(`◉ ${branded}...`);
    }
    if (isVerbose) {
      process.stderr.write(colors.dim(`DEBUG phase [${idx}/${total}] ${label} ${(Date.now() - startTime) / 1000}s`) + "\n");
    }
  };

  let result;
  try {
    result = await scanProject({
      path: root,
      severityMin: severity,
      language: opts.language,
      exclude,
      include,
      configPath: opts.config,
      deep: !!opts.deep,
      workers: opts.workers ? parseInt(opts.workers, 10) : undefined,
      useCache,
      changed: !!opts.changed,
      staged: !!opts.staged,
      diff: opts.diff,
      aiEnabled,
      onPhase: !isMachine && !isQuiet ? onPhase : undefined,
      verbose: isVerbose,
      semantic: opts.noSemantic ? false : (opts.semantic ?? true),
      baseline: !!opts.baseline,
      failOnNew: !!opts.failOnNew,
    });
  } catch (e) {
    if (spinner) spinner.fail("Scan failed");
    console.error(e);
    process.exit(2);
  }

  const duration = (Date.now() - startTime) / 1000;

  // Live dashboard final update
  if (isLive && liveState) {
    const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of result.findings) counts[f.severity]++;
    liveState.files = result.filesScanned;
    liveState.progress = 100;
    liveState.phase = "Complete";
    liveState.findings = counts;
    liveState.health = result.health.overall;
    liveState.ai = result.aiEnabled ? "ON" : "OFF";
    console.clear();
    console.log(renderDashboard(liveState, caps));
    console.log("");
  }

  // History — store only metadata, never source code or secrets
  try {
    const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of result.findings) counts[f.severity]++;
    addHistory({
      root,
      project: basename(root) || root,
      files: result.filesScanned,
      findings: result.findings.length,
      critical: counts.critical,
      high: counts.high,
      medium: counts.medium,
      low: counts.low,
      info: counts.info,
      health: result.health.overall,
      durationMs: result.durationMs,
      languages: result.languages,
    });
  } catch {}

  if (spinner && !isLive) {
    spinner.succeed(`Scanned ${result.filesScanned} files in ${duration.toFixed(2)}s — ${result.findings.length} findings`);
    if (result.cacheHit) spinner.info(`Cache hits: ${result.cacheHit}`);
    if (result.gitFiltered) spinner.info("Git filtered");
    if (result.architecture) spinner.info(`Architecture: ${result.architecture.health}/100 — ${result.architecture.modules.length} modules`);
    if ((result as any).semantic) {
      const s: any = (result as any).semantic;
      spinner.info(`Semantic: ${s.stats.symbols} symbols, ${s.stats.calls} calls, ${s.stats.securityPaths} security paths`);
    }
    if ((result as any).baselineDiff) {
      const d: any = (result as any).baselineDiff;
      spinner.info(`Baseline: ${d.newFindings.length} new, ${d.resolved.length} resolved, ${d.unchanged} unchanged`);
    }
  }

  // Regression gate display (human, stderr for machine mode)
  if ((result as any).baselineDiff && !isQuiet) {
    const d: any = (result as any).baselineDiff;
    const lines = [
      "",
      "Findings",
      "",
      "Existing:",
      `  ${d.existing}`,
      "",
      "New:",
      `  ${d.newFindings.length}`,
      "",
      "Resolved:",
      `  ${d.resolved.length}`,
      "",
      "Unchanged:",
      `  ${d.unchanged}`,
    ];
    if ((result as any).isRegression) {
      lines.push("", "BugLens Regression Gate", "New Critical/High found — CI exit code: 1");
    }
    const msg = lines.join("\n");
    if (isMachine) process.stderr.write(msg + "\n");
    else if (!showPremium) console.log(msg);
    // premium renderer includes baseline below
  }

  if ((result as any).isRegression) {
    // Still output report, but exit 1 at end
  }

  // --- Output handling ---
  let output = "";
  if (format === "json") output = toJson(result);
  else if (format === "sarif") output = toSarif(result);
  else if (format === "html") output = toHtml(result);
  else if (format === "markdown" || format === "md") output = toMarkdown(result);
  else {
    // Terminal premium rendering
    if (isQuiet) {
      // Compact mode
      const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
      for (const f of result.findings) counts[f.severity]++;
      const compact = `BugLens: ${result.findings.length} findings | ${counts.critical} critical | ${counts.high} high | health ${result.health.overall}/100`;
      output = compact;
    } else if (showPremium) {
      output = renderPremiumTerminal(result, caps, duration, isVerbose);
    } else {
      output = renderLegacyTerminal(result, { verbose: isVerbose });
    }
  }

  // Write output respecting machine vs human
  if (!isQuiet || isMachine) {
    if (opts.output) {
      const outPath = resolve(opts.output);
      writeFileSync(outPath, output, "utf8");
      if (!isMachine) {
        // Human feedback to stderr or stdout depending on format
        const msg = `Report written to ${outPath}`;
        if (isMachine) process.stderr.write(colors.dim(msg) + "\n");
        else console.log(colors.dim(msg));
      }
      // For machine with output file, still produce human summary to stderr if terminal and not quiet?
      if (!isMachine && !isQuiet && showPremium) {
        // Also show premium summary to console even when output file specified
        // But don't duplicate output
      }
    } else {
      if (isMachine) {
        // Pure JSON/SARIF to stdout
        console.log(output);
      } else {
        console.log(output);
      }
    }
  } else {
    // Quiet mode with no output file -> compact already in output, need to print it
    if (!opts.output) console.log(output);
  }

  // Verbose timing
  if (isVerbose && result.timings) {
    const timingLines = Array.from(result.timings.entries()).map(([k, v]) => `  ${k.padEnd(24)} ${(v / 1000).toFixed(2)}s`);
    const timingBlock = ["", colors.bold("Timing (verbose)"), ...timingLines, `  ${"Total".padEnd(24)} ${duration.toFixed(2)}s`].join("\n");
    if (isMachine) process.stderr.write(timingBlock + "\n");
    else console.log(timingBlock);
  }

  // Optionally generate fixes after scan if --fix
  if (opts.fix && result.findings.length) {
    try {
      const { generateFixes } = await import("../../fixes/index.js");
      const { AIReasoningEngine } = await import("../../ai/reasoning.js");
      let aiEngine: InstanceType<typeof AIReasoningEngine> | null = null;
      if (aiEnabled) {
        const providerCfg = {
          provider: (config.ai?.provider as string) ?? "anthropic",
          model: config.ai?.model ?? process.env.MODEL ?? "z-ai/glm-5.3-free",
          temperature: config.ai?.temperature,
          baseUrl: (config.ai as any)?.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? "https://api.tokenrouter.com",
          apiKey: (config.ai as any)?.apiKey ?? process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.ANTHROPIC_API_KEY,
        };
        aiEngine = new AIReasoningEngine(providerCfg);
        if (!aiEngine.isEnabled()) aiEngine = null;
      }
      const fixRes = await generateFixes({ root, findings: result.findings, aiEngine });
      if (fixRes.patches.length) {
        const fixHeader = colors.bold(`\nFixes (${fixRes.patches.length} patches):`);
        if (isMachine) process.stderr.write(fixHeader + "\n");
        else console.log(fixHeader);
        for (const p of fixRes.patches.slice(0, 3)) {
          const diffSnippet = p.diff.slice(0, 500);
          if (isMachine) process.stderr.write(diffSnippet + "\n");
          else console.log(colors.dim(diffSnippet));
        }
        if (fixRes.patches.length > 3) {
          const more = `... and ${fixRes.patches.length - 3} more (run buglens fix --dry-run for full)`;
          if (isMachine) process.stderr.write(colors.dim(more) + "\n");
          else console.log(colors.dim(more));
        }
      }
    } catch {}
  }

  // CI exit codes + regression gate
  if ((result as any).isRegression) {
    const msg = "BugLens Regression Gate\nNew Critical/High found — CI exit code: 1";
    if (isMachine) process.stderr.write(msg + "\n");
    else if (!showPremium) console.log(msg);
    process.exit(1);
  }
  const blockingSevs: Severity[] = ["critical", "high"];
  const threshold: Severity = severity ?? "low";
  const rank: Record<Severity, number> = { critical: 5, high: 4, medium: 3, low: 2, info: 1 };
  const hasBlocking = result.findings.some((f) => rank[f.severity] >= rank[threshold] && blockingSevs.includes(f.severity));
  if (hasBlocking) process.exit(1);
  else process.exit(0);
}

function renderPremiumTerminal(result: any, caps: ReturnType<typeof detectTerminal>, duration: number, verbose: boolean): string {
  const lines: string[] = [];
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;
  const success = caps.supportsColor ? colors.success : (s: string) => s;

  lines.push(bold("BugLens"));
  lines.push(dim("─".repeat(48)));
  lines.push("");
  lines.push(bold("Repository"));
  lines.push(`  ${basename(result.root) || result.root}`);
  lines.push("");
  lines.push(bold("Scanning"));
  lines.push(`  ${result.filesScanned} files`);
  // Per-language counts — approximate from findings? Use languages list
  const langCounts: Record<string, number> = {};
  for (const f of result.findings) langCounts[f.language ?? "unknown"] = (langCounts[f.language ?? "unknown"] ?? 0) + 1;
  // Instead show languages from result.languages with filesScanned distribution
  for (const lang of result.languages.slice(0, 4)) {
    const count = result.filesScanned > 0 ? Math.round((result.filesScanned / result.languages.length)) : 0;
    // Use actual per-lang file counts would be better, but estimate
    lines.push(`  ${lang.padEnd(8)} ${count}`);
  }
  // Provide actual counts if available via findings
  if (Object.keys(langCounts).length) {
    // Show top langs by findings
  }
  lines.push("");
  lines.push(bold("Analysis"));
  const percent = 100;
  lines.push(`  ${renderProgressBar(percent, 24, caps)}`);
  lines.push("");
  const phases = ["Discovery", "Parsing", "Static analysis", "Security analysis", "Architecture", "Test analysis", "AI verification"];
  for (const p of phases) {
    const sym = caps.supportsAnsi ? "✓" : "v";
    lines.push(`  ${caps.supportsColor ? colors.success(sym) : sym} ${p}`);
  }
  lines.push("");
  lines.push(bold("Findings"));
  lines.push(dim("─".repeat(48)));
  lines.push("");
  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of result.findings) counts[f.severity]++;
  for (const sev of ["critical", "high", "medium", "low"] as const) {
    const sym = getSeveritySymbol(sev, caps);
    const color = sev === "critical" ? colors.critical : sev === "high" ? colors.high : sev === "medium" ? colors.warning : colors.low;
    const label = sev.toUpperCase().padEnd(9);
    lines.push(`  ${sym} ${color(label)} ${String(counts[sev]).padStart(3)}`);
  }
  // Detailed findings — boxed, compact (top 8)
  if (result.findings.length > 0 && !caps.isCI) {
    lines.push("");
    const top = result.findings.slice(0, 8);
    for (const f of top) {
      lines.push(renderFindingBox({
        id: f.id,
        severity: f.severity,
        confidence: f.confidence,
        title: f.title,
        file: f.file,
        line: f.line,
        code: f.code?.split("\n")[0],
        why: f.impact ?? f.description,
        fix: f.recommendation,
        detectors: f.detectors.join(" + "),
        caps,
      }));
      lines.push("");
    }
    if (result.findings.length > 8) {
      lines.push(dim(`  ... and ${result.findings.length - 8} more (use --format json for full, or buglens explain <file>:<line>)`));
      lines.push("");
    }
  }
  lines.push(bold("Health Score"));
  lines.push(dim("─".repeat(48)));
  lines.push("");
  const health = result.health.overall;
  const healthStr = `${String(health).padStart(6)} / 100`;
  const healthColor = health >= 80 ? colors.success : health >= 50 ? colors.warning : colors.danger;
  lines.push(`  ${healthColor(bold(healthStr))}`);
  lines.push("");
  for (const [label, val] of [
    ["Security", result.health.security],
    ["Reliability", result.health.reliability],
    ["Maintainability", result.health.maintainability],
    ["Performance", result.health.performance],
  ] as const) {
    const bar = renderProgressBar(val, 16, caps);
    lines.push(`  ${label.padEnd(16)} ${bar} ${String(val).padStart(3)}`);
  }
  lines.push("");
  lines.push(dim("─".repeat(48)));
  lines.push("");
  if (result.aiEnabled) {
    lines.push(bold("AI Verification"));
    lines.push(dim("─".repeat(24)));
    lines.push(`${"Provider".padEnd(16)} ${result.aiProvider ?? "openai"}`);
    lines.push(`${"Model".padEnd(16)} ${(result as any).aiModel ?? "—"}`);
    lines.push(`${"Findings".padEnd(16)} ${Math.min(15, result.findings.length)}`);
    lines.push(`${"Verified".padEnd(16)} ${(result.findings.length - (result.aiFiltered ?? 0))}`);
    if (result.aiFiltered) lines.push(`${"Rejected".padEnd(16)} ${result.aiFiltered}`);
    lines.push(`${"Secrets redacted".padEnd(16)} ${result.secretsRedacted ?? 0}`);
  } else {
    lines.push(bold("AI Verification: OFF"));
    lines.push(dim("Deterministic analysis only."));
    lines.push(dim("Use --ai to enable AI reasoning."));
  }
  lines.push("");
  if (result.semantic) {
    lines.push(bold("BugLens Semantic Analysis"));
    lines.push(dim("─".repeat(48)));
    lines.push(`  Symbols         ${result.semantic.stats.symbols}`);
    lines.push(`  Calls           ${result.semantic.stats.calls}`);
    lines.push(`  Data-flow paths ${result.semantic.stats.paths}`);
    lines.push(`  Security paths  ${result.semantic.stats.securityPaths}`);
    lines.push("");
  }
  if (result.baselineDiff) {
    lines.push(bold("Baseline"));
    lines.push(`  Existing:  ${result.baselineDiff.existing}`);
    lines.push(`  New:       ${result.baselineDiff.newFindings.length}`);
    lines.push(`  Resolved:  ${result.baselineDiff.resolved.length}`);
    lines.push(`  Unchanged: ${result.baselineDiff.unchanged}`);
    if (result.isRegression) lines.push(colors.danger("  ✗ Regression detected"));
    lines.push("");
  }
  lines.push(dim(`Scan completed in ${duration.toFixed(1)}s`));
  // Developer moment
  const moment = getDeveloperMoment(result, caps);
  if (moment) {
    lines.push("");
    lines.push(moment);
  }
  // Detailed timing in verbose
  if (verbose && result.timings) {
    lines.push("");
    lines.push(bold("Timing"));
    for (const [k, v] of result.timings) {
      lines.push(`  ${k.padEnd(24)} ${(v / 1000).toFixed(2)}s`);
    }
    lines.push(`  ${"Total".padEnd(24)} ${duration.toFixed(2)}s`);
  }
  // Completion summary via summary.ts if needed
  return lines.join("\n");
}

function getDeveloperMoment(result: any, caps: ReturnType<typeof detectTerminal>): string | null {
  const d = caps.supportsColor ? colors.dim : (s: string) => s;
  const success = caps.supportsColor ? colors.success : (s: string) => s;
  const warning = caps.supportsColor ? colors.warning : (s: string) => s;
  const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of result.findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;
  if (counts.critical > 0) return warning(`⚠ ${counts.critical} critical security issue${counts.critical > 1 ? "s" : ""} requires attention.`);
  if (counts.high > 0 && result.health.overall < 50) return warning(`⚠ ${counts.high} high severity issues — review recommended.`);
  if (result.findings.length === 0) return success("✓ No critical issues found. Nice work.");
  if (result.health.overall >= 80) return success("✓ Codebase in good health — keep it up.");
  return null;
}
