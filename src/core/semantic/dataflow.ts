import { matchSource, matchSink, matchSanitizer } from "./taint.js";

export interface DataFlowNode {
  file: string;
  line: number;
  code: string;
  kind: "source" | "propagation" | "sanitizer" | "sink";
  category?: string;
  confidence: number;
  variable?: string;
}

export interface DataFlowPath {
  source: DataFlowNode;
  sink: DataFlowNode;
  intermediates: DataFlowNode[];
  sanitizers: DataFlowNode[];
  length: number;
  confidence: number;
  sanitized: boolean;
}

// Simple intra-file dataflow via variable tracking
export function analyzeFileDataFlow(relPath: string, code: string): DataFlowPath[] {
  const lines = code.split("\n");
  const paths: DataFlowPath[] = [];

  // Track tainted variables: Map<varName, sourceNode>
  const tainted = new Map<string, DataFlowNode>();
  const sanitizedVars = new Set<string>();

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const trimmed = line.trim();
    // Check sanitizer first
    const sanitizer = matchSanitizer(line);
    if (sanitizer) {
      // Extract variable being sanitized
      const varMatch = line.match(/(\w+)\s*=\s*.*(?:sanitize|normalize|validate|escape)/i) ?? line.match(/(\w+)\s*\(.*\)/);
      const varName = varMatch ? varMatch[1] : undefined;
      if (varName) sanitizedVars.add(varName);
      // Also mark as sanitizer node for path
    }

    // Check source
    const source = matchSource(line);
    if (source) {
      // Extract variable name
      const assign = line.match(/(?:const|let|var)?\s*(\w+)\s*=\s*(.*req\.(query|params|body).*|.*request\..*|.*process\.env.*)/);
      let varName: string | undefined;
      if (assign) varName = assign[1];
      else {
        const simple = line.match(/(\w+)\s*=\s*req\./);
        if (simple) varName = simple[1];
      }
      if (varName) {
        tainted.set(varName, {
          file: relPath,
          line: lineNum,
          code: line.trim().slice(0, 120),
          kind: "source",
          category: source.category,
          confidence: source.confidence,
          variable: varName,
        });
      } else {
        // Direct source without assignment (e.g., req.query.id used directly)
        tainted.set(`__line_${lineNum}`, {
          file: relPath,
          line: lineNum,
          code: line.trim().slice(0, 120),
          kind: "source",
          category: source.category,
          confidence: source.confidence,
        });
      }
    }

    // Propagation: variable = taintedVar or func(taintedVar)
    for (const [varName, sourceNode] of tainted) {
      if (varName.startsWith("__line_")) continue;
      // Check if this line propagates tainted var to new var
      if (line.includes(varName) && lineNum !== sourceNode.line) {
        // Avoid self
        const isSanitized = sanitizedVars.has(varName) || (!!sanitizer && line.includes(varName));
        if (isSanitized) continue;
        // Check if sink on same line
        const sink = matchSink(line);
        if (sink) {
          const sinkNode: DataFlowNode = {
            file: relPath,
            line: lineNum,
            code: line.trim().slice(0, 120),
            kind: "sink",
            category: sink.category,
            confidence: sink.confidence,
          };
          const intermediates: DataFlowNode[] = [];
          // Find intermediate propagation: if varName != source variable, create intermediate
          if (varName !== sourceNode.variable) {
            intermediates.push({
              file: relPath,
              line: lineNum,
              code: `propagation ${varName}`,
              kind: "propagation",
              confidence: 0.85,
              variable: varName,
            });
          }
          const path: DataFlowPath = {
            source: sourceNode,
            sink: sinkNode,
            intermediates,
            sanitizers: [],
            length: intermediates.length + 2,
            confidence: Math.min(0.99, sourceNode.confidence * 0.9 + sink.confidence * 0.1 + (isSanitized ? -0.3 : 0.15)),
            sanitized: isSanitized,
          };
          if (!isSanitized) paths.push(path);
        } else {
          // Propagation to new variable
          const newVarMatch = line.match(/(?:const|let|var)\s+(\w+)\s*=\s*.*\b(\w+)\b/);
          if (newVarMatch) {
            const newVar = newVarMatch[1];
            const usedVar = newVarMatch[2];
            if (usedVar === varName && !tainted.has(newVar)) {
              tainted.set(newVar, {
                file: relPath,
                line: lineNum,
                code: line.trim().slice(0, 120),
                kind: "propagation",
                confidence: 0.85,
                variable: newVar,
              });
            }
          }
          // Function call propagation: foo(taintedVar)
          const callMatch = line.match(/\w+\s*\(\s*(\w+)\s*\)/);
          if (callMatch && callMatch[1] === varName) {
            // Mark argument as tainted for cross-function (heuristic)
            const callVar = `${varName}_call_${lineNum}`;
            tainted.set(callVar, {
              file: relPath,
              line: lineNum,
              code: line.trim().slice(0, 120),
              kind: "propagation",
              confidence: 0.8,
              variable: callVar,
            });
          }
        }
      }
    }

    // Direct sink without tainted var but with source pattern on same line (e.g., db.query(req.query.id))
    const sinkDirect = matchSink(line);
    const sourceDirect = matchSource(line);
    if (sinkDirect && sourceDirect && !paths.some((p) => p.sink.line === lineNum)) {
      paths.push({
        source: {
          file: relPath,
          line: lineNum,
          code: line.trim().slice(0, 120),
          kind: "source",
          category: sourceDirect.category,
          confidence: sourceDirect.confidence,
        },
        sink: {
          file: relPath,
          line: lineNum,
          code: line.trim().slice(0, 120),
          kind: "sink",
          category: sinkDirect.category,
          confidence: sinkDirect.confidence,
        },
        intermediates: [],
        sanitizers: [],
        length: 2,
        confidence: 0.75,
        sanitized: false,
      });
    }
  });

  return paths;
}

export function analyzeCrossFile(
  filePaths: Map<string, string>, // relPath -> code
  callGraph: { caller: string; callee: string; file: string; line: number }[]
): DataFlowPath[] {
  const allPaths: DataFlowPath[] = [];
  // Build function -> file map for call graph
  const funcToFile = new Map<string, string>();
  // For each file, analyze intra-file
  for (const [relPath, code] of filePaths) {
    const intra = analyzeFileDataFlow(relPath, code);
    allPaths.push(...intra);
  }

  // Cross-file: if a source taints a variable that is passed to a function, and that function has a sink
  // Heuristic: look for call edges where argument is tainted
  // We have already added call propagation heuristic, but we can extend by checking callGraph
  // For now, cross-file paths are approximated via shared variable names across files
  // (e.g., userId passed to findUser which does db.query)
  // This is handled via reference resolution and call graph in semantic/index.ts

  return allPaths;
}
