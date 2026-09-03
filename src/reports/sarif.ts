import type { ScanResult } from "../core/scanner/scan.js";

const levelMap: Record<string, string> = {
  critical: "error",
  high: "error",
  medium: "warning",
  low: "note",
  info: "note",
};

export function toSarif(result: ScanResult): string {
  const sarif = {
    $schema: "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json",
    version: "2.1.0",
    runs: [{
      tool: {
        driver: {
          name: "BugLens",
          version: "0.1.0",
          informationUri: "https://github.com/buglens/buglens",
          rules: [...new Map(result.findings.map(f => [f.id, f])).values()].map(f => ({
            id: f.id,
            name: f.title,
            shortDescription: { text: f.title },
            fullDescription: { text: f.description },
            help: { text: f.recommendation },
            properties: { tags: [f.category, f.severity], confidence: f.confidence },
          })),
        },
      },
      results: result.findings.map(f => ({
        ruleId: f.id,
        level: levelMap[f.severity] ?? "warning",
        message: { text: `${f.title}: ${f.description}` },
        locations: [{
          physicalLocation: {
            artifactLocation: { uri: f.file },
            region: { startLine: f.line, startColumn: f.column ?? 1 },
          },
        }],
        properties: {
          severity: f.severity,
          confidence: f.confidence,
          category: f.category,
          fingerprint: (f as any).fingerprint,
          semantic: (f as any).semantic ? {
            sources: (f as any).semantic.sources,
            sinks: (f as any).semantic.sinks,
            paths: (f as any).semantic.paths?.map((p: any) => ({
              source: `${p.source?.file}:${p.source?.line}`,
              sink: `${p.sink?.file}:${p.sink?.line}`,
              length: p.length,
              confidence: p.confidence,
            })),
            callChain: (f as any).semantic.callChain,
          } : undefined,
        },
      })),
    }],
  };
  return JSON.stringify(sarif, null, 2);
}
