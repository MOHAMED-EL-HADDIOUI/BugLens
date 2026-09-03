import type { SymbolEntry } from "./symbols.js";
import type { ParsedFile } from "../parser/index.js";
import { walk, textOf, lineOf } from "../parser/ast-utils.js";

export interface CallEdge {
  caller: string; // e.g. UsersController.getUser
  callee: string; // e.g. UserService.getUser
  file: string;
  line: number;
  confidence: number;
  unresolved?: boolean;
}

export function buildCallGraph(
  symbols: SymbolEntry[],
  parsedFiles: Map<string, ParsedFile | null>,
  codeByFile: Map<string, string>
): CallEdge[] {
  const edges: CallEdge[] = [];
  const symbolNames = new Set(symbols.map((s) => s.name));

  // Helper to find enclosing function for a call
  function findCaller(file: string, line: number): string {
    const candidates = symbols.filter((s) => s.file === file && (s.kind === "function" || s.kind === "method" || s.kind === "controller" || s.kind === "service") && s.line <= line);
    if (!candidates.length) return `${file}:${line}`;
    // Closest preceding
    candidates.sort((a, b) => b.line - a.line);
    return candidates[0].name;
  }

  // Collect all files to process (union of parsedFiles and codeByFile)
  const allFiles = new Set<string>([...parsedFiles.keys(), ...codeByFile.keys()]);
  for (const relPath of allFiles) {
    const parsed = parsedFiles.get(relPath) ?? null;
    const code = codeByFile.get(relPath) ?? "";
    if (!code) continue;
    // Use tree-sitter if available
    if (parsed && !parsed.tree.rootNode.hasError) {
      try {
        for (const n of walk(parsed.tree.rootNode)) {
          if (n.type === "call_expression" || n.type === "call" || n.type === "member_expression") {
            let calleeName = "";
            if (n.type === "call_expression") {
              const fn = n.childForFieldName("function") ?? n.namedChildren[0];
              if (fn) calleeName = textOf(fn, code).split(/[.(]/)[0].trim().slice(0, 80);
            } else if (n.type === "call") {
              const fn = n.child(0);
              if (fn) calleeName = textOf(fn, code).split(/[.(]/)[0].trim().slice(0, 80);
            }
            let fullCallee = "";
            if (n.type === "call_expression") {
              const fn = n.childForFieldName("function");
              if (fn) fullCallee = textOf(fn, code).slice(0, 120);
            }
            const name = fullCallee || calleeName;
            if (!name || name.length < 2) continue;
            if (name.includes(" ")) continue;
            const caller = findCaller(relPath, lineOf(n));
            const isKnown = symbolNames.has(name.split(".").pop() ?? "");
            edges.push({
              caller,
              callee: name,
              file: relPath,
              line: lineOf(n),
              confidence: isKnown ? 0.94 : 0.6,
              unresolved: !isKnown,
            });
          }
        }
      } catch {}
    }
    // Fallback regex for all languages (always run, even if tree-sitter succeeded, to catch missed)
    const lines = code.split("\n");
    lines.forEach((line, idx) => {
      const callRe = /(\w+(?:\.\w+)*)\s*\(/g;
      let m: RegExpExecArray | null;
      while ((m = callRe.exec(line))) {
        const callee = m[1];
        if (!callee || ["if", "for", "while", "switch", "catch"].includes(callee)) continue;
        if (edges.some((e) => e.file === relPath && e.line === idx + 1 && e.callee === callee)) continue;
        const caller = findCaller(relPath, idx + 1);
        const isKnown = symbolNames.has(callee.split(".").pop() ?? "");
        edges.push({
          caller,
          callee,
          file: relPath,
          line: idx + 1,
          confidence: isKnown ? 0.85 : 0.55,
          unresolved: !isKnown,
        });
        if (edges.filter((e) => e.file === relPath && e.line === idx + 1).length > 5) break;
      }
    });
  }

  // Deduplicate
  const seen = new Set<string>();
  const deduped: CallEdge[] = [];
  for (const e of edges) {
    const key = `${e.caller}->${e.callee}@${e.file}:${e.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(e);
  }
  return deduped.slice(0, 5000); // cap
}
