import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
import chalk from "chalk";
import { scanProject } from "../../core/scanner/scan.js";
import { loadConfig } from "../../core/config/loader.js";
import { AIReasoningEngine } from "../../ai/reasoning.js";
import { generateFixes } from "../../fixes/index.js";

export interface FixCliOpts {
  yes?: boolean;
  dryRun?: boolean;
  ai?: boolean;
  noAi?: boolean;
  config?: string;
}

export async function runFix(target: string | undefined, opts: FixCliOpts): Promise<void> {
  const root = resolve(target ?? ".");
  const config = loadConfig(root, opts.config);

  const aiEnabled = opts.ai ?? (config.ai?.enabled ?? false);
  if (opts.noAi) console.log(chalk.dim("AI disabled via --no-ai"));

  // Scan first
  console.log(chalk.bold(`Scanning ${root} for fixable findings...`));
  const result = await scanProject({ path: root, configPath: opts.config, useCache: false });
  if (result.findings.length === 0) {
    console.log(chalk.green("✓ No findings — nothing to fix."));
    return;
  }

  console.log(chalk.dim(`Found ${result.findings.length} findings, generating patches...`));

  let aiEngine: AIReasoningEngine | null = null;
  if (aiEnabled && !opts.noAi) {
    const providerCfg = {
      provider: config.ai?.provider ?? "anthropic",
      model: config.ai?.model ?? process.env.MODEL ?? "z-ai/glm-5.3-free",
      temperature: config.ai?.temperature ?? 0,
      baseUrl: (config.ai as any)?.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? "https://api.tokenrouter.com",
      apiKey: (config.ai as any)?.apiKey ?? process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.OPENAI_API_KEY ?? process.env.ANTHROPIC_API_KEY,
    };
    aiEngine = new AIReasoningEngine(providerCfg);
    if (!aiEngine.isEnabled()) {
      console.log(chalk.yellow(`AI enabled but provider ${providerCfg.provider} not configured (missing API key). Using heuristic fixes only.`));
      console.log(chalk.dim(`Set ${providerCfg.provider === "openai" ? "OPENAI_API_KEY" : "API_KEY"} or configure ai.apiKey in .buglens.yml`));
    } else {
      console.log(chalk.dim(`AI provider: ${providerCfg.provider} (${providerCfg.model ?? "default"})`));
    }
  }

  const fixResult = await generateFixes({
    root,
    findings: result.findings,
    allFiles: undefined, // scanProject could expose files list; for now we re-discover via fix generation reading files
    aiEngine,
    requireConfirmation: config.fixes?.require_confirmation ?? true,
  });

  if (fixResult.patches.length === 0) {
    console.log(chalk.yellow("No auto-fixable findings (need manual review)."));
    console.log(chalk.dim("Supported auto-fixes: SQL injection, hardcoded secrets, XSS, eval, empty catch. AI can expand coverage when enabled."));
    return;
  }

  console.log(chalk.bold(`\nGenerated ${fixResult.patches.length} patch(es):\n`));
  for (const p of fixResult.patches) {
    console.log(chalk.bold(`[${p.finding.id}] ${p.finding.title}`) + chalk.dim(` — ${p.file}:${p.finding.line} (${p.risk} risk)`));
    console.log(chalk.dim(p.explanation));
    console.log(chalk.gray(p.diff));
    console.log(chalk.dim("─".repeat(48)));
  }

  if (opts.dryRun) {
    console.log(chalk.yellow("\n--dry-run: patches not applied."));
    return;
  }

  if (!opts.yes && (config.fixes?.require_confirmation ?? true)) {
    console.log(chalk.yellow("\nPatches NOT applied. Review above, then run with --yes to apply."));
    console.log(chalk.dim("Each patch would: validate syntax → identify relevant tests → apply → run tests → re-scan → reject if new critical/high appear."));
    return;
  }

  console.log(chalk.bold("\nApplying patches..."));
  const { applyPatchesAndValidate } = await import("../../fixes/index.js");
  const originalHigh = result.findings.filter((f) => f.severity === "critical" || f.severity === "high").length;
  const applied = await applyPatchesAndValidate(fixResult.patches as any, root, originalHigh);
  if (!applied.ok) {
    console.log(chalk.red(`\n✗ Patches rejected: ${applied.reason}`));
    if (applied.testsPassed === false) console.log(chalk.red("Relevant tests failed — rolled back."));
    if (applied.newFindings !== undefined) console.log(chalk.dim(`New findings: ${applied.newFindings}`));
    process.exit(1);
  }
  console.log(chalk.green(`\n✓ Applied ${fixResult.patches.length} patch(es).`));
  if (applied.testsPassed) console.log(chalk.green("✓ Relevant tests passed."));
  else if (applied.testsPassed === undefined) console.log(chalk.dim("No relevant tests found — skipped test run."));
  console.log(chalk.dim(`Re-scan high-severity after fix: ${applied.newFindings ?? 0}`));
  console.log(chalk.green("Done. Review changes with git diff."));
}
