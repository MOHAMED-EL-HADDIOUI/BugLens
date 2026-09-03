import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { ParsedFile } from "../parser/index.js";
import { extractSymbols, type SymbolEntry } from "./symbols.js";
import { buildCallGraph, type CallEdge } from "./callgraph.js";
import { analyzeFileDataFlow, type DataFlowPath } from "./dataflow.js";
import { enrichPathsWithCallGraph, type EnrichedPath } from "./paths.js";
import { loadSemanticCache, saveSemanticCache, getSemanticCached, setSemanticCached, semanticHash } from "./semantic-cache.js";
import { hashConfig } from "../cache/index.js";
import { loadConfig } from "../config/loader.js";

export interface SemanticResult {
  symbols: SymbolEntry[];
  callGraph: CallEdge[];
  paths: DataFlowPath[];
  enrichedPaths: EnrichedPath[];
  stats: {
    symbols: number;
    calls: number;
    paths: number;
    securityPaths: number;
    files: number;
  };
  durationMs: number;
}

export interface SemanticOptions {
  root: string;
  files: { relPath: string; absPath: string; language: string }[];
  parsedFiles: Map<string, ParsedFile | null>;
  codeByFile: Map<string, string>;
  useCache?: boolean;
  configPath?: string;
}

export async function analyzeSemantic(opts: SemanticOptions): Promise<SemanticResult> {
  const started = Date.now();
  const config = loadConfig(opts.root, opts.configPath);
  const configHash = hashConfig(config);
  const useCache = opts.useCache !== false;

  const semanticCache = useCache ? loadSemanticCache(opts.root) : null;

  const allSymbols: SymbolEntry[] = [];
  const allCallEdges: CallEdge[] = [];
  const allPaths: DataFlowPath[] = [];

  // Per-file symbol extraction (with cache)
  for (const file of opts.files) {
    const code = opts.codeByFile.get(file.relPath) ?? "";
    if (!code) continue;
    const hash = semanticHash(code, configHash);
    if (useCache && semanticCache) {
      const cached = getSemanticCached(semanticCache, file.relPath, hash);
      if (cached) {
        allSymbols.push(...(cached.symbols as SymbolEntry[]));
        allCallEdges.push(...(cached.callEdges as CallEdge[]));
        allPaths.push(...(cached.paths as DataFlowPath[]));
        continue;
      }
    }

    const parsed = opts.parsedFiles.get(file.relPath) ?? null;
    const symbols = extractSymbols(parsed, file.relPath, code);
    allSymbols.push(...symbols);

    // Dataflow per file
    const paths = analyzeFileDataFlow(file.relPath, code);
    allPaths.push(...paths);

    if (useCache && semanticCache) {
      setSemanticCached(semanticCache, file.relPath, hash, {
        symbols,
        callEdges: [], // call edges built globally
        paths,
      });
    }
  }

  // Build call graph globally (needs all symbols and parsed)
  const callGraph = buildCallGraph(allSymbols, opts.parsedFiles, opts.codeByFile);
  allCallEdges.push(...callGraph);

  // Enrich paths with call graph
  const enriched = enrichPathsWithCallGraph(allPaths, callGraph);

  // Update cache with call graph (global, store per-root)
  if (useCache && semanticCache) {
    saveSemanticCache(opts.root, semanticCache);
  }

  const securityPaths = enriched.filter((p) => ["sql", "shell", "html", "path", "ssrf"].includes(p.sink.category ?? ""));

  return {
    symbols: allSymbols,
    callGraph: allCallEdges,
    paths: allPaths,
    enrichedPaths: enriched,
    stats: {
      symbols: allSymbols.length,
      calls: allCallEdges.length,
      paths: allPaths.length,
      securityPaths: securityPaths.length,
      files: opts.files.length,
    },
    durationMs: Date.now() - started,
  };
}

export function semanticConfidence(path: DataFlowPath, hasCallChain: boolean, sanitized: boolean, aiConfirmed: boolean): number {
  // Transparent model: +0.20 exact source, +0.20 resolved propagation, +0.20 known sink, +0.15 complete call chain, +0.15 no sanitizer, +0.10 AI confirmation
  let c = 0;
  if (path.source.confidence >= 0.9) c += 0.2;
  else if (path.source.confidence >= 0.7) c += 0.1;
  if (path.intermediates.length > 0 || path.length > 2) c += 0.2;
  else c += 0.1;
  if (path.sink.confidence >= 0.9) c += 0.2;
  else if (path.sink.confidence >= 0.7) c += 0.1;
  if (hasCallChain) c += 0.15;
  if (!sanitized) c += 0.15;
  else c -= 0.15;
  if (aiConfirmed) c += 0.1;
  return Math.max(0, Math.min(1, c));
}
