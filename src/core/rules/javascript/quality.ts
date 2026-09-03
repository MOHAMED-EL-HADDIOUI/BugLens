import type { Rule } from "../types.js";
import { makeFinding } from "../helpers.js"
import type { Finding } from "../../findings/types.js";
import { walk, lineOf, textOf } from "../../parser/ast-utils.js";

const JS_LANGS = ["javascript", "typescript", "tsx"];

export const jsQualityRules: Rule[] = [
  {
    id: "QLT-001",
    title: "Excessive function complexity (too many parameters / large)",
    category: "quality",
    severity: "low",
    confidence: 0.8,
    languages: JS_LANGS,
    description: "Function has too many parameters or is excessively large.",
    check(ctx) {
      const findings: Finding[] = [];
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            if (["function_declaration", "function", "method_definition", "arrow_function"].includes(n.type)) {
              // param count
              const params = n.childForFieldName("parameters");
              if (params) {
                const count = params.namedChildren.length;
                // For arrow_function, params may be directly namedChildren
                if (count > 5) {
                  findings.push(makeFinding(ctx, this, {
                    line: lineOf(n),
                    evidence: [`Function has ${count} parameters (threshold 5)`],
                    recommendation: "Encapsulate parameters into an options object.",
                    root_cause: "Too many parameters",
                    impact: "Hard to maintain and test.",
                  }));
                }
              } else if (n.type === "arrow_function") {
                // single param without parens won't have parameters field
              }
              // size check: large function > 80 lines
              const lines = n.endPosition.row - n.startPosition.row + 1;
              if (lines > 80) {
                findings.push(makeFinding(ctx, this, {
                  line: lineOf(n),
                  evidence: [`Function spans ${lines} lines (threshold 80)`],
                  recommendation: "Split into smaller functions.",
                }));
              }
              // deep nesting check
              let maxDepth = 0;
              const stack: { node: typeof n; depth: number }[] = [{ node: n, depth: 0 }];
              // BFS to find nested control depth
              // simple DFS
              const dfs = (node: typeof n, depth: number) => {
                const isControl = ["if_statement", "for_statement", "while_statement", "try_statement", "switch_statement"].includes(node.type);
                const nd = isControl ? depth + 1 : depth;
                maxDepth = Math.max(maxDepth, nd);
                for (const ch of node.namedChildren) dfs(ch, nd);
              };
              dfs(n, 0);
              if (maxDepth > 4) {
                findings.push(makeFinding(ctx, this, {
                  line: lineOf(n),
                  evidence: [`Nesting depth ${maxDepth} exceeds 4`],
                  recommendation: "Reduce nesting via early returns / extraction.",
                }));
              }
            }
          }
        } catch {}
      }
      return findings;
    },
  },
];
