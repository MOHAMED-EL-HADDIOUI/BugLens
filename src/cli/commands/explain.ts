import { resolve, dirname, join } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import chalk from "chalk";
import { scanProject } from "../../core/scanner/scan.js";

export async function runExplain(target: string, opts: { config?: string; ai?: boolean } = {}): Promise<void> {
  const m = target.match(/^(.+):(\d+)(?::(\d+))?$/);
  if (!m) {
    console.error(chalk.red("Usage: buglens explain <file>:<line>  e.g. buglens explain src/app.ts:42"));
    process.exit(2);
  }
  const [, file, lineStr] = m;
  const lineNum = parseInt(lineStr, 10);
  // Determine project root: walk up from file's dir to find .git or .buglens.yml, else use cwd
  let root = resolve(".");
  try {
    const absFile = resolve(file);
    if (existsSync(absFile)) {
      let cur = dirname(absFile);
      for (let i = 0; i < 6; i++) {
        if (existsSync(join(cur, ".git")) || existsSync(join(cur, ".buglens.yml")) || existsSync(join(cur, "package.json")) || existsSync(join(cur, "pyproject.toml"))) {
          root = cur;
          break;
        }
        const parent = dirname(cur);
        if (parent === cur) break;
        cur = parent;
      }
      // Fallback for DataPilot AI path containing spaces
      if (absFile.includes("DataPilot AI")) {
        const idx = absFile.indexOf("DataPilot AI") + "DataPilot AI".length;
        root = absFile.slice(0, idx);
      }
    }
  } catch {}
  const result = await scanProject({ path: root, configPath: opts.config, aiEnabled: !!opts.ai });

  const normFile = file.replace(/\\/g, "/");
  const hits = result.findings.filter((f) => {
    const rel = f.file.replace(/\\/g, "/");
    return normFile.endsWith(rel) || rel.endsWith(normFile) || rel === normFile;
  }).filter((f) => f.line === lineNum);
  if (!hits.length) {
    // also try fuzzy: same file, nearby line +-2
    const nearby = result.findings.filter((f) => {
      const rel = f.file.replace(/\\/g, "/");
      return normFile.endsWith(rel) || rel.endsWith(normFile);
    }).filter((f) => Math.abs(f.line - lineNum) <= 2);
    if (nearby.length) {
      console.log(chalk.yellow(`No finding at exact ${file}:${lineNum}, but nearby:`));
      for (const f of nearby) {
        console.log(chalk.bold(`[${f.id}] ${f.title}`) + chalk.dim(` at ${f.file}:${f.line}`));
        console.log(`  ${f.description}`);
        console.log(`  Confidence ${(f.confidence * 100).toFixed(0)}% · ${f.severity}`);
      }
      return;
    }
    console.log(chalk.yellow(`No findings at ${file}:${lineNum}`));
    // show snippet if file exists
    const abs = resolve(file);
    if (existsSync(abs)) {
      const lines = readFileSync(abs, "utf8").split("\n");
      const start = Math.max(0, lineNum - 4);
      const end = Math.min(lines.length, lineNum + 3);
      console.log(chalk.dim("\nSource context:"));
      for (let i = start; i < end; i++) {
        const marker = i + 1 === lineNum ? chalk.red("→") : " ";
        console.log(`${marker} ${String(i + 1).padStart(4)} │ ${lines[i]}`);
      }
    }
    return;
  }

  for (const f of hits) {
    console.log(chalk.bold(`[${f.id}] ${f.title}`));
    console.log(chalk.dim(`${f.file}:${f.line}:${f.column ?? 1}`) + `  ${f.severity.toUpperCase()}  confidence ${(f.confidence * 100).toFixed(0)}%`);
    console.log("");
    console.log(chalk.bold("What is wrong?"));
    console.log(`  ${f.description}`);
    if (f.root_cause) { console.log(chalk.bold("\nWhy is it wrong?")); console.log(`  ${f.root_cause}`); }
    if (f.impact) { console.log(chalk.bold("\nWhat could happen?")); console.log(`  ${f.impact}`); }
    if (f.evidence.length) { console.log(chalk.bold("\nHow do we know? (evidence)")); for (const e of f.evidence) console.log(`  • ${e}`); }
    console.log(chalk.bold("\nHow to fix:"));
    console.log(`  ${f.recommendation}`);
    if (f.code) { console.log(chalk.dim("\nCode:")); console.log(chalk.dim(f.code.split("\n").slice(0, 5).join("\n"))); }
    // AI enrichment if requested
    if (opts.ai) {
      try {
        const { loadConfig } = await import("../../core/config/loader.js");
        const cfg = loadConfig(root, opts.config);
        const { AIReasoningEngine } = await import("../../ai/reasoning.js");
        const engine = new AIReasoningEngine({
          provider: (cfg.ai?.provider as string) ?? "openai",
          model: cfg.ai?.model,
          temperature: cfg.ai?.temperature,
          baseUrl: (cfg.ai as any)?.baseUrl,
          apiKey: (cfg.ai as any)?.apiKey,
        });
        if (engine.isEnabled()) {
          console.log(chalk.dim("\n🤖 AI explanation (provider: " + (cfg.ai?.provider ?? "openai") + "):"));
          const aiText = await engine.explainFinding(f, root);
          if (aiText) console.log(aiText.slice(0, 2000));
          else console.log(chalk.dim("(no AI response — check API key)"));
        } else {
          console.log(chalk.yellow("\nAI not configured — set OPENAI_API_KEY or enable ollama."));
        }
      } catch (e) {
        console.log(chalk.dim(`\nAI explain failed: ${String(e).slice(0, 200)}`));
      }
    }
    console.log("");
    console.log(chalk.dim("─".repeat(48)));
  }
}
