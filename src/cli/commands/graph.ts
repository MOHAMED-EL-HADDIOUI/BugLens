import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import chalk from "chalk";
import { discoverFiles } from "../../core/scanner/discovery.js";
import { parseFile } from "../../core/parser/index.js";
import { analyzeSemantic } from "../../core/semantic/index.js";
import { buildArchitectureGraph } from "../../architecture/graph.js";
import { detectTerminal } from "../ui/terminal.js";
import { colors } from "../ui/colors.js";

export async function runGraph(target: string | undefined, opts: { calls?: boolean; dependencies?: boolean; json?: boolean } = {}): Promise<void> {
  const caps = detectTerminal();
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;
  const root = resolve(target ?? ".");

  const files = await discoverFiles({ root });
  const codeByFile = new Map<string, string>();
  const parsedFiles = new Map<string, any>();
  for (const f of files) {
    try {
      const code = readFileSync(f.absPath, "utf8");
      codeByFile.set(f.relPath, code);
      const parsed = await parseFile(f.absPath, f.language).catch(() => null);
      parsedFiles.set(f.relPath, parsed);
    } catch {}
  }

  const semantic = await analyzeSemantic({ root, files, parsedFiles, codeByFile, useCache: true });
  const arch = buildArchitectureGraph(files, root);

  if (opts.json) {
    console.log(JSON.stringify({ semantic: semantic.stats, architecture: arch, callGraph: semantic.callGraph.slice(0, 100) }, null, 2));
    return;
  }

  if (opts.calls) {
    console.log(bold("BugLens Call Graph"));
    console.log(dim("─".repeat(48)));
    console.log("");
    console.log(`Calls: ${semantic.stats.calls}  Symbols: ${semantic.stats.symbols}`);
    console.log("");
    for (const edge of semantic.callGraph.slice(0, 30)) {
      const conf = Math.round(edge.confidence * 100);
      console.log(`${edge.caller} ${dim("→")} ${edge.callee}  ${dim(`${edge.file}:${edge.line} ${conf}%${edge.unresolved ? " unresolved" : ""}`)}`);
    }
    if (semantic.callGraph.length > 30) console.log(dim(`... and ${semantic.callGraph.length - 30} more`));
    return;
  }

  if (opts.dependencies) {
    console.log(bold("BugLens Dependencies"));
    console.log(dim("─".repeat(48)));
    console.log("");
    console.log(`Modules: ${arch.modules.length}  Edges: ${arch.stats.edges}`);
    for (const m of arch.modules.slice(0, 20)) {
      console.log(`  ${m}`);
    }
    return;
  }

  console.log(bold("BugLens Semantic Architecture"));
  console.log(dim("─".repeat(48)));
  console.log("");
  console.log(`Modules              ${arch.modules.length}`);
  console.log(`Symbols              ${semantic.stats.symbols}`);
  console.log(`Calls                ${semantic.stats.calls}`);
  console.log(`Cross-module calls   ${arch.stats.edges}`);
  console.log(`Data-flow paths      ${semantic.stats.paths}`);
  console.log(`Security paths       ${semantic.stats.securityPaths}`);
  console.log("");
  console.log(`Circular dependencies    ${arch.stats.circularCount}`);
  console.log(`High coupling modules    ${arch.hotspots.filter((h) => h.imports > 8).length}`);
  console.log(`Security hotspots        ${semantic.stats.securityPaths}`);
  console.log(`Data-flow hotspots       ${Math.min(5, semantic.stats.securityPaths)}`);
  console.log("");
  if (arch.hotspots.length) {
    console.log(bold("Hotspots"));
    for (const h of arch.hotspots.slice(0, 3)) {
      console.log(`  ${h.file} — ${h.imports} deps`);
    }
    console.log("");
  }
  console.log(dim("Use --calls for call graph, --dependencies for modules, --json for machine"));
}
