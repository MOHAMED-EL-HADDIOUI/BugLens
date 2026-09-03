import type { SymbolEntry } from "./symbols.js";

export interface Reference {
  name: string;
  definition: SymbolEntry | null;
  file: string;
  line: number;
  confidence: number;
  unresolved: boolean;
}

export function resolveReferences(symbols: SymbolEntry[], allSymbols: SymbolEntry[]): Reference[] {
  const byName = new Map<string, SymbolEntry[]>();
  for (const s of allSymbols) {
    const arr = byName.get(s.name) ?? [];
    arr.push(s);
    byName.set(s.name, arr);
  }

  const refs: Reference[] = [];
  for (const s of symbols) {
    // For each symbol that is a variable or function, find references via name matching
    // Heuristic: look for same name in other files
    const candidates = byName.get(s.name) ?? [];
    for (const cand of candidates) {
      if (cand.file === s.file && cand.line === s.line) continue;
      // Simple high-confidence if names match exactly and file is different or same function scope
      refs.push({
        name: s.name,
        definition: s,
        file: cand.file,
        line: cand.line,
        confidence: cand.file === s.file ? 0.88 : 0.75,
        unresolved: false,
      });
    }
    // If no definition found, mark unresolved
    if (candidates.length <= 1) {
      // Check if it's an import/unknown
      refs.push({
        name: s.name,
        definition: null,
        file: s.file,
        line: s.line,
        confidence: 0.4,
        unresolved: true,
      });
    }
  }
  return refs;
}

export function buildDefinitionMap(symbols: SymbolEntry[]): Map<string, SymbolEntry> {
  const m = new Map<string, SymbolEntry>();
  for (const s of symbols) {
    const key = `${s.file}:${s.line}:${s.name}`;
    m.set(key, s);
    // Also by name+file
    m.set(`${s.file}:${s.name}`, s);
  }
  return m;
}
