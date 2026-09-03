import type { Rule } from "../types.js";
import { makeFinding } from "../helpers.js"
import type { Finding } from "../../findings/types.js";
import { walk, lineOf, textOf } from "../../parser/ast-utils.js";

const PY = ["python"];

export const pyBugRules: Rule[] = [
  {
    id: "BUG-PY-001",
    title: "Bare except swallowing exception",
    category: "bug",
    severity: "medium",
    confidence: 0.85,
    languages: PY,
    description: "Bare except or empty except block hides errors.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (/^except\s*:/.test(line)) {
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`Bare except at line ${i + 1}`],
            recommendation: "Catch specific exceptions (e.g. except ValueError:).",
            impact: "Masks bugs",
          }));
        }
        if (/^except\s+.*:\s*$/.test(line)) {
          const next = (lines[i + 1] ?? "").trim();
          if (next === "pass" || next === "...") {
            findings.push(makeFinding(ctx, this, {
              line: i + 1,
              evidence: [`Except with only pass at ${i + 1}`],
              recommendation: "Handle or log the exception.",
            }));
          }
        }
      }
      return findings;
    },
  },
  {
    id: "BUG-PY-002",
    title: "Possible infinite loop (while True without break)",
    category: "bug",
    severity: "medium",
    confidence: 0.65,
    languages: PY,
    description: "while True loop without break/return.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (!/while\s+True\s*:/.test(lines[i])) continue;
        const window = lines.slice(i, i + 25).join("\n");
        if (!/\bbreak\b|\breturn\b/.test(window)) {
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`while True without break`],
            recommendation: "Ensure termination condition.",
          }));
        }
      }
      return findings;
    },
  },
  {
    id: "QLT-PY-001",
    title: "Large function (Python)",
    category: "quality",
    severity: "low",
    confidence: 0.75,
    languages: PY,
    description: "Function is excessively large.",
    check(ctx) {
      const findings: Finding[] = [];
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            if (n.type === "function_definition") {
              const lines = n.endPosition.row - n.startPosition.row + 1;
              if (lines > 80) {
                findings.push(makeFinding(ctx, this, {
                  line: lineOf(n),
                  evidence: [`Function spans ${lines} lines`],
                  recommendation: "Split into smaller functions.",
                }));
              }
              const params = n.childForFieldName("parameters");
              if (params && params.namedChildren.length > 5) {
                findings.push(makeFinding(ctx, this, {
                  line: lineOf(n),
                  evidence: [`${params.namedChildren.length} parameters`],
                  recommendation: "Use dataclass / options object.",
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
