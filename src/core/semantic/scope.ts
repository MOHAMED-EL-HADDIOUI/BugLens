import type { SymbolEntry } from "./symbols.js";

export interface Scope {
  file: string;
  function?: string;
  line: number;
  symbols: SymbolEntry[];
}

export function buildScopes(symbols: SymbolEntry[]): Scope[] {
  const byFile = new Map<string, SymbolEntry[]>();
  for (const s of symbols) {
    const arr = byFile.get(s.file) ?? [];
    arr.push(s);
    byFile.set(s.file, arr);
  }
  const scopes: Scope[] = [];
  for (const [file, list] of byFile) {
    // Group by function
    const funcs = list.filter((s) => s.kind === "function" || s.kind === "method" || s.kind === "controller" || s.kind === "service");
    for (const fn of funcs) {
      const inFn = list.filter((s) => s.file === file && s.line >= fn.line && s.line < fn.line + 50);
      scopes.push({ file, function: fn.name, line: fn.line, symbols: inFn });
    }
    if (funcs.length === 0) {
      scopes.push({ file, line: 1, symbols: list });
    }
  }
  return scopes;
}
