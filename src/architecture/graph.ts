import { readFileSync, existsSync } from "node:fs";
import { dirname, relative, join } from "node:path";

export interface ArchitectureReport {
  health: number; // 0-100
  summary: string;
  modules: string[];
  circularDependencies: string[][];
  hotspots: { file: string; imports: number }[];
  layerViolations: string[];
  stats: { files: number; edges: number; circularCount: number };
}

function extractImports(code: string, language: string): string[] {
  const imports: string[] = [];
  const add = (m: RegExp, idx = 1) => {
    let match: RegExpExecArray | null;
    while ((match = m.exec(code))) {
      if (match[idx]) imports.push(match[idx].trim());
    }
  };

  if (["javascript", "typescript", "tsx"].includes(language)) {
    add(/import\s+[^'"]*from\s+['"]([^'"]+)['"]/g, 1);
    add(/import\s*\(\s*['"]([^'"]+)['"]\s*\)/g, 1);
    add(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/g, 1);
    add(/import\s+['"]([^'"]+)['"]/g, 1);
  } else if (language === "python") {
    add(/^\s*import\s+([^\n#]+)/gm, 1);
    add(/^\s*from\s+([^\s]+)\s+import/gm, 1);
  } else if (language === "java") {
    add(/^\s*import\s+([^;]+);/gm, 1);
  } else if (language === "go") {
    add(/^\s*import\s+(?:"([^"]+)"|`([^`]+)`)/gm, 1);
    add(/"([^"]+)"/g, 1); // fallback for multi-import block handled loosely
  } else if (language === "php") {
    add(/^\s*(?:require|include)(?:_once)?\s*\(?\s*['"]([^'"]+)['"]/gm, 1);
    add(/^\s*use\s+([^;]+);/gm, 1);
  } else {
    // generic fallback: look for quoted paths that look like imports
    add(/from\s+['"]([^'"]+)['"]/g, 1);
  }
  return imports.map((s) => s.split(",")[0].trim()).filter(Boolean);
}

function toModule(relPath: string): string {
  // module = top-level directory or file's directory
  const parts = relPath.split("/");
  if (parts.length <= 2) return parts[0] ?? relPath;
  return parts.slice(0, 2).join("/");
}

export function buildArchitectureGraph(
  files: { relPath: string; absPath: string; language: string }[],
  root: string
): ArchitectureReport {
  const graph = new Map<string, Set<string>>();
  const fileToModule = new Map<string, string>();
  const moduleImports = new Map<string, Set<string>>();

  for (const f of files) {
    const mod = toModule(f.relPath);
    fileToModule.set(f.relPath, mod);
    if (!graph.has(mod)) graph.set(mod, new Set());
  }

  let edges = 0;

  for (const f of files) {
    let code: string;
    try {
      code = readFileSync(f.absPath, "utf8");
    } catch { continue; }
    if (code.length > 500_000) continue;
    const imports = extractImports(code, f.language);
    const fromMod = fileToModule.get(f.relPath)!;
    for (const imp of imports) {
      // normalize import to module heuristic: relative imports -> resolve
      let targetMod: string | null = null;
      if (imp.startsWith(".")) {
        // relative
        try {
          const dir = dirname(f.relPath);
          const resolved = join(dir, imp).replace(/\\/g, "/");
          // find file that matches resolved prefix
          const match = files.find((x) => x.relPath.startsWith(resolved) || x.relPath === resolved + ".ts" || x.relPath === resolved + ".js");
          if (match) targetMod = fileToModule.get(match.relPath) ?? null;
          else targetMod = toModule(resolved);
        } catch { targetMod = null; }
      } else {
        // external or absolute alias — treat as external module name (first segment)
        const seg = imp.split("/")[0].replace(/^@/, "");
        if (seg && !seg.includes(":")) targetMod = seg;
      }
      if (targetMod && targetMod !== fromMod) {
        const set = graph.get(fromMod)!;
        if (!set.has(targetMod)) {
          set.add(targetMod);
          edges++;
        }
        // also track moduleImports for hotspot
      }
    }
  }

  // detect circular dependencies via DFS at module level
  const visited = new Set<string>();
  const stack = new Set<string>();
  const cycles: string[][] = [];

  function dfs(node: string, path: string[]) {
    visited.add(node);
    stack.add(node);
    path.push(node);
    for (const nb of graph.get(node) ?? []) {
      if (!graph.has(nb)) continue; // external
      if (!visited.has(nb)) dfs(nb, [...path]);
      else if (stack.has(nb)) {
        // found cycle
        const idx = path.indexOf(nb);
        if (idx !== -1) cycles.push([...path.slice(idx), nb]);
      }
    }
    stack.delete(node);
  }

  for (const mod of graph.keys()) if (!visited.has(mod)) dfs(mod, []);

  // hotspots: modules with most outgoing edges
  const hotspots = [...graph.entries()]
    .map(([mod, deps]) => ({ file: mod, imports: deps.size }))
    .sort((a, b) => b.imports - a.imports)
    .slice(0, 5);

  // layer violations heuristic: UI importing database / infra leaking
  const violations: string[] = [];
  for (const [mod] of graph) {
    const lower = mod.toLowerCase();
    const deps = graph.get(mod) ?? new Set();
    for (const dep of deps) {
      const dlow = dep.toLowerCase();
      if ((lower.includes("controller") || lower.includes("ui") || lower.includes("component")) && (dlow.includes("db") || dlow.includes("repository") || dlow.includes("prisma") || dlow.includes("database"))) {
        violations.push(`${mod} → ${dep}: controller/UI should not directly access DB layer`);
      }
      if (lower.includes("domain") && (dlow.includes("infra") || dlow.includes("controller"))) {
        violations.push(`${mod} → ${dep}: domain should not depend on infrastructure`);
      }
    }
  }

  const circularCount = cycles.length;
  const health = Math.max(0, Math.min(100, 100 - circularCount * 15 - violations.length * 5 - Math.min(20, hotspots[0]?.imports ?? 0)));

  const summaryLines: string[] = [];
  summaryLines.push(`Architecture Health: ${health}/100`);
  summaryLines.push("");
  if (health >= 80) summaryLines.push("Strong: clear service boundaries");
  if (circularCount === 0) summaryLines.push("✓ No circular dependencies");
  else summaryLines.push(`⚠ ${circularCount} circular dependencies`);
  if (violations.length) summaryLines.push(`⚠ ${violations.length} layer violations`);
  if (hotspots[0] && hotspots[0].imports > 8) summaryLines.push(`⚠ Hotspot: ${hotspots[0].file} (${hotspots[0].imports} deps)`);

  return {
    health,
    summary: summaryLines.join("\n"),
    modules: [...graph.keys()],
    circularDependencies: cycles,
    hotspots,
    layerViolations: violations,
    stats: { files: files.length, edges, circularCount },
  };
}
