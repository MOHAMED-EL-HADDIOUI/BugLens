import type { ScanResult } from "../core/scanner/scan.js";

export function toJson(result: ScanResult): string {
  return JSON.stringify({
    tool: "buglens",
    version: "0.1.0",
    root: result.root,
    filesScanned: result.filesScanned,
    filesCached: result.filesCached,
    languages: result.languages,
    health: result.health,
    architecture: result.architecture,
    tests: result.tests,
    durationMs: result.durationMs,
    cacheHit: result.cacheHit,
    gitFiltered: result.gitFiltered,
    aiEnabled: result.aiEnabled,
    aiProvider: (result as any).aiProvider,
    secretsRedacted: (result as any).secretsRedacted,
    aiFiltered: (result as any).aiFiltered,
    semantic: result.semantic ? {
      sources: result.semantic.enrichedPaths.flatMap((p) => [p.source]),
      sinks: result.semantic.enrichedPaths.map((p) => p.sink),
      paths: result.semantic.enrichedPaths.map((p) => ({
        source: p.source,
        sink: p.sink,
        intermediates: p.intermediates,
        sanitizers: p.sanitizers,
        length: p.length,
        confidence: p.confidence,
      })),
      callChain: result.semantic.callGraph.slice(0, 200),
      sanitizers: [],
      stats: result.semantic.stats,
    } : undefined,
    baselineDiff: result.baselineDiff ? {
      existing: result.baselineDiff.existing,
      newFindings: result.baselineDiff.newFindings.length,
      resolved: result.baselineDiff.resolved.length,
      unchanged: result.baselineDiff.unchanged,
    } : undefined,
    isRegression: result.isRegression,
    findings: result.findings,
  }, null, 2);
}
