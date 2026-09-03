import type { DataFlowPath, DataFlowNode } from "./dataflow.js";
import type { CallEdge } from "./callgraph.js";

export interface EnrichedPath extends DataFlowPath {
  callChain: CallEdge[];
  fileChain: string[];
}

export function enrichPathsWithCallGraph(
  paths: DataFlowPath[],
  callGraph: CallEdge[]
): EnrichedPath[] {
  const enriched: EnrichedPath[] = [];
  for (const p of paths) {
    const chain: CallEdge[] = [];
    // Find call edges that connect source file to sink file via intermediate
    // Simple: find edges where caller file is source file and callee leads to sink file
    const sourceFile = p.source.file;
    const sinkFile = p.sink.file;
    if (sourceFile !== sinkFile) {
      const connecting = callGraph.filter((e) => e.file === sourceFile || e.file === sinkFile);
      chain.push(...connecting.slice(0, 3));
    }
    enriched.push({
      ...p,
      callChain: chain,
      fileChain: [...new Set([sourceFile, ...chain.map((c) => c.file), sinkFile])],
    });
  }
  return enriched;
}

export function pathToString(path: DataFlowPath): string {
  const nodes: string[] = [];
  nodes.push(`${path.source.variable ?? "source"} @ ${path.source.file}:${path.source.line}`);
  for (const i of path.intermediates) nodes.push(`${i.variable ?? "prop"} @ ${i.file}:${i.line}`);
  nodes.push(`${path.sink.category ?? "sink"} @ ${path.sink.file}:${path.sink.line}`);
  return nodes.join(" → ");
}

export function pathFingerprint(path: DataFlowPath): string {
  // Stable fingerprint for baseline: source+sink+symbol
  return `${path.source.category}:${path.source.file}:${path.source.line}->${path.sink.category}:${path.sink.file}:${path.sink.line}`;
}
