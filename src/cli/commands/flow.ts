import { resolve, dirname } from "node:path";
import { readFileSync, existsSync } from "node:fs";
import chalk from "chalk";
import { scanProject } from "../../core/scanner/scan.js";
import { detectTerminal } from "../ui/terminal.js";
import { colors } from "../ui/colors.js";
import { analyzeSemantic } from "../../core/semantic/index.js";
import { discoverFiles } from "../../core/scanner/discovery.js";
import { parseFile } from "../../core/parser/index.js";

export async function runFlow(target: string, opts: { config?: string } = {}): Promise<void> {
  const caps = detectTerminal();
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;

  const m = target.match(/^(.+):(\d+)$/);
  if (!m) {
    console.error(chalk.red("Usage: buglens flow <file>:<line>  e.g. buglens flow src/users/repository.ts:42"));
    process.exit(2);
  }
  const [, file, lineStr] = m;
  const lineNum = parseInt(lineStr, 10);
  const root = resolve(".");
  // Find file
  const abs = resolve(file);
  if (!existsSync(abs)) {
    console.error(chalk.red(`File not found: ${file}`));
    process.exit(2);
  }

  console.log(bold("BugLens Data Flow"));
  console.log(dim("─".repeat(48)));
  console.log("");

  // Run semantic analysis
  const discovered = await discoverFiles({ root });
  const codeByFile = new Map<string, string>();
  const parsedFiles = new Map<string, any>();
  for (const f of discovered) {
    try {
      const code = readFileSync(f.absPath, "utf8");
      codeByFile.set(f.relPath, code);
      const parsed = await parseFile(f.absPath, f.language).catch(() => null);
      parsedFiles.set(f.relPath, parsed);
    } catch {}
  }

  const semantic = await analyzeSemantic({ root, files: discovered, parsedFiles, codeByFile, useCache: false });
  // Find paths that include this file:line as source or sink
  const rel = file.replace(/\\/g, "/");
  // Also try relative
  let relNorm = rel;
  if (rel.includes(":")) relNorm = rel.split(":")[0];
  // Find from discovered
  const matchedFile = discovered.find((f) => f.relPath.endsWith(relNorm) || relNorm.endsWith(f.relPath))?.relPath ?? relNorm;

  const matching = semantic.enrichedPaths.filter(
    (p) =>
      (p.source.file === matchedFile && Math.abs(p.source.line - lineNum) <= 5) ||
      (p.sink.file === matchedFile && Math.abs(p.sink.line - lineNum) <= 5) ||
      p.intermediates.some((n) => n.file === matchedFile && Math.abs(n.line - lineNum) <= 5)
  );

  // Fallback: same file
  let paths = matching;
  if (paths.length === 0) {
    paths = semantic.enrichedPaths.filter((p) => p.sink.file === matchedFile || p.source.file === matchedFile);
  }
  if (paths.length === 0) {
    console.log(dim(`No data-flow paths found for ${file}:${lineNum}`));
    console.log(dim(`Found ${semantic.stats.paths} total paths, ${semantic.stats.securityPaths} security`));
    return;
  }

  const path = paths[0];
  console.log(colors.bold(`${path.sink.category?.toUpperCase() ?? "FLOW"} ${path.source.category ?? ""}`));
  console.log("");
  console.log(bold("SOURCE"));
  console.log(`  ${path.source.code.slice(0, 80)}`);
  console.log(dim(`  ${path.source.file}:${path.source.line}`));
  console.log("");
  console.log(dim("      ↓"));
  console.log("");
  for (const inter of path.intermediates) {
    console.log(bold("PROPAGATION"));
    console.log(`  ${inter.code.slice(0, 80)}`);
    console.log(dim(`  ${inter.file}:${inter.line}`));
    console.log("");
    console.log(dim("      ↓"));
    console.log("");
  }
  if (path.callChain.length) {
    console.log(bold("CALL CHAIN"));
    for (const c of path.callChain) {
      console.log(`  ${c.caller} → ${c.callee} ${dim(`(${c.file}:${c.line})`)}`);
    }
    console.log("");
    console.log(dim("      ↓"));
    console.log("");
  }
  console.log(bold("SINK"));
  console.log(`  ${path.sink.code.slice(0, 80)}`);
  console.log(dim(`  ${path.sink.file}:${path.sink.line}`));
  console.log("");
  console.log(bold("Status:"));
  const sanitized = path.sanitized;
  if (sanitized) console.log(colors.success("● SANITIZED"));
  else console.log(colors.danger("● UNSANITIZED"));
  console.log("");
  console.log(bold("Confidence:"));
  console.log(`${Math.round(path.confidence * 100)}%`);
  if (path.callChain.length) console.log(dim(`Call chain confidence boosted`));
}
