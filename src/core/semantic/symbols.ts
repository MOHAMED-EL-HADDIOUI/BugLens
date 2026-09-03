import type { ParsedFile } from "../parser/index.js";
import { walk, textOf, lineOf } from "../parser/ast-utils.js";

export type SymbolKind =
  | "function"
  | "method"
  | "class"
  | "variable"
  | "constant"
  | "import"
  | "export"
  | "parameter"
  | "interface"
  | "type"
  | "route"
  | "controller"
  | "service"
  | "repository"
  | "database"
  | "http"
  | "filesystem"
  | "shell";

export interface SymbolEntry {
  name: string;
  kind: SymbolKind;
  file: string;
  line: number;
  column?: number;
  parameters?: string[];
  calls?: string[];
  exports?: boolean;
  isSink?: boolean;
  isSource?: boolean;
  raw?: string;
}

const SINK_PATTERNS: Record<string, RegExp[]> = {
  database: [/\.query\s*\(/, /\.execute\s*\(/, /connection\.execute/, /db\.query/, /cursor\.execute/, /Statement\.execute/],
  shell: [/exec\s*\(/, /spawn\s*\(/, /child_process/, /Command::new/, /shell_exec/, /system\s*\(/, /popen/],
  http: [/fetch\s*\(/, /axios\./, /requests\./, /http\.Client/, /redirect\s*\(/, /sendFile/],
  filesystem: [/readFile/, /writeFile/, /open\s*\(/, /File\.ReadAllText/, /sendFile/],
  eval: [/eval\s*\(/, /new Function/, /dangerouslySetInnerHTML/, /innerHTML/],
};

const SOURCE_PATTERNS: Record<string, RegExp[]> = {
  web: [/req\.query/, /req\.params/, /req\.body/, /request\.args/, /request\.form/, /request\.GET/, /request\.POST/],
  env: [/process\.env/, /os\.environ/, /System\.getenv/],
  file: [/readFile/, /open\s*\(/, /File\.ReadAllText/],
  network: [/fetch/, /axios/, /requests/, /http\.Client/],
};

export function extractSymbols(parsed: ParsedFile | null, relPath: string, code: string): SymbolEntry[] {
  const out: SymbolEntry[] = [];
  const lowerPath = relPath.toLowerCase();
  const fileKind = inferFileKind(lowerPath);

  if (parsed && !parsed.tree.rootNode.hasError) {
    try {
      for (const n of walk(parsed.tree.rootNode)) {
        const t = n.type;
        // functions
        if (t === "function_declaration" || t === "function" || t === "function_definition" || t === "method_definition" || t === "arrow_function") {
          const nameNode = n.childForFieldName("name") ?? n.child(1);
          let name = nameNode ? textOf(nameNode, code).slice(0, 80) : "";
          if (!name && t === "method_definition") {
            const prop = n.childForFieldName("property");
            if (prop) name = textOf(prop, code).slice(0, 80);
          }
          if (!name) continue;
          // Skip anonymous
          if (name.length < 1 || name === "anonymous") continue;
          const params: string[] = [];
          const paramsNode = n.childForFieldName("parameters");
          if (paramsNode) {
            for (const p of paramsNode.namedChildren) {
              const txt = textOf(p, code).split(/[=:,]/)[0].trim().slice(0, 40);
              if (txt) params.push(txt);
            }
          }
          out.push({
            name: name.trim(),
            kind: t === "method_definition" ? "method" : "function",
            file: relPath,
            line: lineOf(n),
            parameters: params,
            calls: [],
            exports: isExported(n, code),
          });
        }
        // classes
        if (t === "class_declaration" || t === "class_definition" || t === "class") {
          const nameNode = n.childForFieldName("name");
          if (nameNode) {
            out.push({
              name: textOf(nameNode, code).slice(0, 80),
              kind: "class",
              file: relPath,
              line: lineOf(n),
              exports: isExported(n, code),
            });
          }
        }
        // variables
        if (t === "variable_declarator" || t === "assignment" || t === "lexical_declaration") {
          const nameNode = n.childForFieldName("name") ?? n.child(0);
          if (nameNode) {
            const name = textOf(nameNode, code).slice(0, 80).trim();
            if (name && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
              out.push({
                name,
                kind: lowerPath.includes("const") || textOf(n, code).includes("const") ? "constant" : "variable",
                file: relPath,
                line: lineOf(n),
              });
            }
          }
        }
        // imports
        if (t === "import_statement" || t === "import_from_statement") {
          out.push({
            name: textOf(n, code).slice(0, 120),
            kind: "import",
            file: relPath,
            line: lineOf(n),
          });
        }
      }
    } catch {}
  }

  // Fallback regex for all languages + file-kind heuristics
  const lines = code.split("\n");
  lines.forEach((line, idx) => {
    // Cheap regex to catch functions not caught by tree-sitter
    const fnMatch = line.match(/^\s*(?:function|def|func|fn|public|private|protected)?\s*(\w+)\s*\(/);
    if (fnMatch && !out.some((s) => s.line === idx + 1 && s.name === fnMatch[1])) {
      // Avoid false positives for control statements
      if (!["if", "for", "while", "switch", "catch"].includes(fnMatch[1])) {
        out.push({ name: fnMatch[1], kind: "function", file: relPath, line: idx + 1 });
      }
    }
  });

  // Infer extra kinds from file path
  if (fileKind) {
    out.forEach((s) => {
      if (s.kind === "function" || s.kind === "method") {
        if (fileKind === "controller") s.kind = "controller";
        else if (fileKind === "service") s.kind = "service";
        else if (fileKind === "repository") s.kind = "repository";
      }
    });
    // Add file-level symbol for route/controller etc
    if (["route", "controller", "service", "repository"].includes(fileKind)) {
      out.push({ name: fileKind, kind: fileKind as SymbolKind, file: relPath, line: 1 });
    }
  }

  // Tag sinks/sources via patterns
  for (const s of out) {
    const raw = code.split("\n")[s.line - 1] ?? "";
    for (const [kind, regs] of Object.entries(SINK_PATTERNS)) {
      if (regs.some((r) => r.test(raw))) s.isSink = true;
    }
    for (const [kind, regs] of Object.entries(SOURCE_PATTERNS)) {
      if (regs.some((r) => r.test(raw))) s.isSource = true;
    }
  }

  // Also detect sinks/sources at line level even if no symbol
  lines.forEach((line, idx) => {
    const isSinkLine = Object.values(SINK_PATTERNS).some((regs) => regs.some((r) => r.test(line)));
    const isSourceLine = Object.values(SOURCE_PATTERNS).some((regs) => regs.some((r) => r.test(line)));
    if (isSinkLine) {
      const exists = out.some((s) => s.line === idx + 1 && s.isSink);
      if (!exists) out.push({ name: line.trim().slice(0, 60), kind: "database", file: relPath, line: idx + 1, isSink: true });
    }
    if (isSourceLine) {
      const exists = out.some((s) => s.line === idx + 1 && s.isSource);
      if (!exists) out.push({ name: line.trim().slice(0, 60), kind: "variable", file: relPath, line: idx + 1, isSource: true });
    }
  });

  return out;
}

function isExported(n: any, code: string): boolean {
  let p: any = n.parent;
  let depth = 0;
  while (p && depth < 3) {
    const txt = textOf(p, code).slice(0, 200);
    if (/export/.test(txt)) return true;
    p = p.parent;
    depth++;
  }
  return false;
}

function inferFileKind(lowerPath: string): string | null {
  if (lowerPath.includes("route") || lowerPath.includes("router") || lowerPath.includes("controller") && lowerPath.includes("controller")) {
    if (lowerPath.includes("controller")) return "controller";
    if (lowerPath.includes("route")) return "route";
  }
  if (lowerPath.includes("controller")) return "controller";
  if (lowerPath.includes("service")) return "service";
  if (lowerPath.includes("repository") || lowerPath.includes("repo") || lowerPath.includes("model")) return "repository";
  if (lowerPath.includes("route")) return "route";
  return null;
}
