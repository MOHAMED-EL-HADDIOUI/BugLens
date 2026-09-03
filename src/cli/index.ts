#!/usr/bin/env node
import { Command } from "commander";
import chalk from "chalk";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { runScan } from "./commands/scan.js";
import { runInit } from "./commands/init.js";
import { runConfig } from "./commands/config.js";
import { runExplain } from "./commands/explain.js";
import { runFix } from "./commands/fix.js";
import { runDoctor } from "./commands/doctor.js";
import { runBaseline } from "./commands/baseline.js";
import { runFlow } from "./commands/flow.js";
import { runGraph } from "./commands/graph.js";
import { detectTerminal, shouldAnimate } from "./ui/terminal.js";
import { renderBanner, renderMiniBanner } from "./ui/banner.js";
import { runStartupAnimation } from "./ui/animation.js";
import { colors } from "./ui/colors.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
let version = "0.1.0";
let pkg: any = {};
try {
  pkg = JSON.parse(readFileSync(join(__dirname, "../../package.json"), "utf8"));
  version = pkg.version;
} catch {}

const caps = detectTerminal();
const noAnimation = !!process.env.BUGLENS_NO_ANIMATION || caps.isCI || !caps.supportsAnsi;

// Handle `buglens` with no args — show branded startup (do NOT auto-scan)
const rawArgs = process.argv.slice(2);
if (rawArgs.length === 0) {
  const isInteractive = caps.isInteractive && !caps.isCI && caps.supportsAnsi && !noAnimation;
  // Banner
  if (caps.supportsColor || caps.supportsAnsi) {
    console.log(renderBanner(version, caps));
  } else {
    console.log(`BugLens v${version}\nAI Code Intelligence Engine\n`);
  }
  console.log("");

  if (isInteractive && !process.env.BUGLENS_NO_ANIMATION) {
    await runStartupAnimation(caps);
  }

  // Premium box for quick start
  const boxTop = "┌──────────────────────────────────────────────────────┐";
  const boxBottom = "└──────────────────────────────────────────────────────┘";
  const b = caps.supportsAnsi ? boxTop : "--------------------------------------------------------";
  const bb = caps.supportsAnsi ? boxBottom : "--------------------------------------------------------";
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  console.log(dim(b));
  console.log(`${dim("│")} ${colors.bold("QUICK START".padEnd(50))} ${dim("│")}`);
  console.log(`${dim("│")} ${" ".repeat(50)} ${dim("│")}`);
  console.log(`${dim("│")}   ${colors.brand("buglens scan .".padEnd(22))} ${dim("Scan current project".padEnd(22))} ${dim("│")}`);
  console.log(`${dim("│")}   ${colors.brand("buglens scan . --deep".padEnd(22))} ${dim("Deep analysis".padEnd(22))} ${dim("│")}`);
  console.log(`${dim("│")}   ${colors.brand("buglens scan --changed".padEnd(22))} ${dim("Analyze Git changes".padEnd(22))} ${dim("│")}`);
  console.log(`${dim("│")}   ${colors.brand("buglens fix .".padEnd(22))} ${dim("Generate safe fixes".padEnd(22))} ${dim("│")}`);
  console.log(`${dim("│")}   ${colors.brand("buglens doctor".padEnd(22))} ${dim("Diagnose installation".padEnd(22))} ${dim("│")}`);
  console.log(dim(bb));
  console.log("");

  // Detect project
  let detected = "";
  try {
    const { detectProject } = await import("../core/scanner/language.js");
    const markers = detectProject(process.cwd());
    if (markers.length) {
      const hasTs = markers.some((m) => m.includes("typescript") || m.includes("javascript"));
      const hasPy = markers.some((m) => m.includes("python"));
      detected = hasTs && hasPy ? "TypeScript • npm • Vitest" : hasTs ? "TypeScript • npm • Vitest" : hasPy ? "Python • pip • Pytest" : markers[0] ?? "project";
    } else if (existsSync(join(process.cwd(), "package.json")) || existsSync(join(process.cwd(), "pyproject.toml"))) {
      detected = "project files — ready to scan";
    }
  } catch {}
  if (detected) {
    console.log(colors.bold("Detected project"));
    console.log(`  ${detected}`);
    console.log("");
    console.log(colors.dim("Recommended:"));
    console.log(`  ${colors.brand("buglens scan .")}`);
    console.log("");
  }

  console.log(dim(`Run ${colors.accent("buglens --help")} for all commands.`));
  console.log("");

  // Interactive menu when TTY
  if (caps.isInteractive && !caps.isCI && !process.env.BUGLENS_NO_ANIMATION) {
    const { runLauncher } = await import("./ui/launcher.js");
    await runLauncher();
  }

  process.exit(0);
}

const program = new Command();
program
  .name("buglens")
  .description("BugLens — AI-powered code intelligence\n\nDetect → Verify → Fix → Validate")
  .version(version, "-v, --version", "output version");

// Help redesign per spec
const repoUrl = pkg.repository?.url?.replace(/^git\+/, "").replace(/\.git$/, "") ?? pkg.homepage ?? "https://github.com/buglens/buglens";
const helpText = `
USAGE
  buglens <command> [options]

COMMANDS
  scan        Scan a repository
  fix         Generate safe fixes
  explain     Explain a finding
  findings    Browse findings
  report      Generate a report
  flow        Show data-flow for a location
  graph       Show call graph / dependencies
  compare     Compare scans
  history     Scan history
  baseline    Manage baselines (create/show/update/clear)
  doctor      Diagnose installation
  init        Create configuration
  config      Manage configuration
  version     Show version

QUICK START
  buglens scan .
  buglens scan . --deep
  buglens scan . --semantic
  buglens scan --changed
  buglens fix . --dry-run
  buglens flow src/users/repository.ts:42
  buglens doctor

ENVIRONMENT
  NO_COLOR              Disable colors
  FORCE_COLOR           Force colors
  BUGLENS_NO_ANIMATION  Disable animations
  CI                    CI mode (deterministic)

Learn more:
  ${repoUrl}
`;

program.addHelpText("beforeAll", () => {
  const c = detectTerminal();
  if (c.isCI || !c.supportsColor) return "";
  return `\n${renderMiniBanner(version, c)}\n`;
});

program.addHelpText("afterAll", helpText);

program.command("scan")
  .alias("s")
  .description("Scan a repository")
  .argument("[path]", "path to scan (default: .)")
  .option("--path <path>", "path to scan")
  .option("--language <lang>", "filter by language (javascript, typescript, python, java, go, rust, c, cpp, csharp, php, kotlin, swift)")
  .option("--severity <level>", "minimum severity (critical|high|medium|low|info)")
  .option("--format <format>", "output format (terminal|json|sarif|html|markdown)")
  .option("--output <file>", "write report to file")
  .option("--json", "output JSON (shorthand for --format json)")
  .option("--sarif", "output SARIF (shorthand for --format sarif)")
  .option("--html", "output HTML (shorthand for --format html)")
  .option("--live", "live dashboard during scan")
  .option("--quiet", "suppress terminal output")
  .option("--verbose", "verbose evidence + timing")
  .option("--deep", "deep analysis (enables more expensive checks)")
  .option("--ai", "enable AI reasoning")
  .option("--no-ai", "disable AI reasoning")
  .option("--fix", "generate fixes after scan (preview)")
  .option("--changed", "only scan changed files (git diff)")
  .option("--staged", "only scan staged files (git diff --cached)")
  .option("--diff <ref>", "only scan files changed vs <ref> (e.g. HEAD~1, origin/main)")
  .option("--exclude <patterns>", "comma-separated exclude globs")
  .option("--include <patterns>", "comma-separated include globs")
  .option("--config <path>", "path to .buglens.yml")
  .option("--workers <n>", "worker count (default 8)")
  .option("--no-cache", "disable file hash cache")
  .option("--clear-cache", "clear cache before scan")
  .option("--semantic", "enable semantic analysis")
  .option("--no-semantic", "disable semantic analysis")
  .option("--baseline", "compare against baseline")
  .option("--fail-on-new", "fail if new findings vs baseline")
  .action(async (pathArg: string | undefined, opts) => {
    const target = pathArg ?? opts.path;
    await runScan(target, opts);
  });

program.command("fix")
  .alias("f")
  .description("Generate and validate fixes")
  .argument("[path]", "path to fix (default: .)")
  .option("--yes", "apply without confirmation")
  .option("--dry-run", "show diff without applying")
  .option("--ai", "enable AI for better fixes")
  .option("--no-ai", "disable AI")
  .option("--config <path>", "path to .buglens.yml")
  .action(async (pathArg, opts) => {
    await runFix(pathArg, opts);
  });

program.command("explain")
  .description("Explain a finding")
  .argument("<target>", "file:line  e.g. src/auth.ts:42")
  .option("--config <path>", "path to .buglens.yml")
  .option("--ai", "enrich with AI explanation")
  .action(async (target: string, opts) => {
    await runExplain(target, opts);
  });

program.command("report")
  .description("Generate a report")
  .argument("[path]", "path to report (default: .)")
  .option("--format <format>", "terminal|json|sarif|html|markdown", "terminal")
  .option("--output <file>", "write to file")
  .option("--config <path>", "path to .buglens.yml")
  .action(async (pathArg, opts) => {
    const target = pathArg ?? ".";
    await runScan(target, { format: opts.format, output: opts.output, config: opts.config });
  });

program.command("init")
  .description("Create .buglens.yml")
  .argument("[path]", "directory to init (default: .)")
  .option("--ci", "also generate GitHub workflow")
  .action(async (pathArg, opts) => {
    // Interactive wizard if TTY
    const interactive = detectTerminal().isInteractive && !detectTerminal().isCI;
    if (interactive && !existsSync(join(resolve(pathArg ?? "."), ".buglens.yml"))) {
      const { runInitWizard } = await import("./commands/init.js");
      await runInitWizard(pathArg, opts);
    } else {
      runInit(pathArg);
    }
  });

program.command("config")
  .description("Inspect configuration")
  .argument("[path]", "project root")
  .option("--config <path>", "explicit config path")
  .action((pathArg, opts) => {
    runConfig(pathArg, opts);
  });

program.command("doctor")
  .alias("d")
  .description("Diagnose installation")
  .action(async () => {
    await runDoctor();
  });

program.command("findings")
  .description("Browse findings interactively")
  .argument("[path]", "path to scan (default: .)")
  .option("--config <path>", "path to .buglens.yml")
  .action(async (pathArg, opts) => {
    const target = pathArg ?? ".";
    const { scanProject } = await import("../core/scanner/scan.js");
    const result = await scanProject({ path: resolve(target), configPath: opts.config, useCache: true });
    const { runFindingsExplorer } = await import("./ui/findings.js");
    await runFindingsExplorer(result.findings, target);
  });

program.command("history")
  .description("Show recent scan history")
  .action(async () => {
    const { renderHistory } = await import("./ui/compare.js");
    console.log(renderHistory());
  });

program.command("compare")
  .description("Compare latest two scans")
  .action(async () => {
    const { renderCompare } = await import("./ui/compare.js");
    console.log(renderCompare());
  });

program.command("flow")
  .description("Show data-flow for a finding location")
  .argument("<target>", "file:line  e.g. src/users/repository.ts:42")
  .option("--config <path>", "path to .buglens.yml")
  .action(async (target: string, opts) => {
    await runFlow(target, opts);
  });

program.command("graph")
  .description("Show semantic architecture / call graph")
  .argument("[path]", "path to analyze (default: .)")
  .option("--calls", "show call graph")
  .option("--dependencies", "show module dependencies")
  .option("--json", "machine JSON")
  .action(async (pathArg, opts) => {
    await runGraph(pathArg, opts);
  });

const baselineCmd = program.command("baseline").description("Manage baselines");
baselineCmd
  .command("create")
  .description("Create baseline from current findings")
  .argument("[path]", "project root (default: .)")
  .action(async (pathArg) => {
    await runBaseline("create", pathArg);
  });
baselineCmd
  .command("show")
  .description("Show baseline")
  .argument("[path]", "project root (default: .)")
  .action(async (pathArg) => {
    await runBaseline("show", pathArg);
  });
baselineCmd
  .command("update")
  .description("Update baseline to current")
  .argument("[path]", "project root (default: .)")
  .action(async (pathArg) => {
    await runBaseline("update", pathArg);
  });
baselineCmd
  .command("clear")
  .description("Clear baseline")
  .argument("[path]", "project root (default: .)")
  .action(async (pathArg) => {
    await runBaseline("clear", pathArg);
  });

program.command("version")
  .description("Show version")
  .action(() => {
    const c = detectTerminal();
    const dim = c.supportsColor ? colors.dim : (s: string) => s;
    const bold = c.supportsColor ? colors.bold : (s: string) => s;
    console.log(bold("BugLens"));
    console.log("");
    console.log(`${dim("Version".padEnd(12))} ${version}`);
    console.log(`${dim("Node".padEnd(12))} ${process.version}`);
    console.log(`${dim("Platform".padEnd(12))} ${process.platform}-${process.arch}`);
    console.log(`${dim("Architecture".padEnd(12))} ${process.arch}`);
    console.log("");
    console.log(`${dim("Core".padEnd(12))} ${pkg.description ?? "AI Code Intelligence Engine"}`);
    console.log(`${dim("Parser".padEnd(12))} tree-sitter`);
    console.log(`${dim("AI".padEnd(12))} ${pkg.dependencies?.["web-tree-sitter"] ? "available" : "—"} (use --ai to enable)`);
    if (pkg.repository?.url) console.log(`${dim("Repository".padEnd(12))} ${repoUrl}`);
  });

program.showHelpAfterError("(add --help for usage)");
program.configureOutput({
  writeErr: (str) => process.stderr.write(str),
});

// Human-friendly error experience
program.exitOverride((err: any) => {
  const caps = detectTerminal();
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;
  const isVerbose = process.argv.includes("--verbose");
  if (err.code === "commander.helpDisplayed" || err.code === "commander.version") {
    throw err;
  }
  console.log("");
  console.log(bold("BugLens"));
  console.log(dim("─".repeat(48)));
  console.log("");
  console.log(`${caps.supportsColor ? colors.danger("✗") : "x"} ${bold("Unable to complete command")}`);
  console.log("");
  if (err.message) console.log(dim(err.message));
  if (!isVerbose) console.log(dim("\nTry --verbose for details, or buglens --help"));
  else if (err.stack) console.log(dim(err.stack));
  process.exit(err.exitCode ?? 2);
});

program.parseAsync(process.argv).catch((err) => {
  if (err.code === "commander.helpDisplayed" || err.code === "commander.version") process.exit(0);
  const caps = detectTerminal();
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  console.log("");
  console.log(dim("─".repeat(48)));
  console.log(`${caps.supportsColor ? colors.danger("✗") : "x"} ${err?.message ?? String(err)}`);
  if (process.argv.includes("--verbose") && err.stack) console.log(dim(err.stack));
  process.exit(2);
});
