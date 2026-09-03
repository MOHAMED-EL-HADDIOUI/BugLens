import type { Rule } from "../types.js";
import type { Finding } from "../../findings/types.js";
import { makeFinding } from "../helpers.js";
import { walk, lineOf, textOf } from "../../parser/ast-utils.js";

const JS_LANGS = ["javascript", "typescript", "tsx"];

export const jsBugRules: Rule[] = [
  {
    id: "BUG-001",
    title: "Empty catch block swallows exception",
    category: "bug",
    severity: "medium",
    confidence: 0.88,
    languages: JS_LANGS,
    description: "Catch block is empty or only contains a comment, silently swallowing errors.",
    check(ctx) {
      const findings: Finding[] = [];
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            if (n.type === "catch_clause") {
              const body = n.childForFieldName("body");
              if (!body) continue;
              const txt = textOf(body, ctx.code).trim();
              // body is "{ ... }"
              const inner = txt.replace(/^\{|\}$/g, "").trim();
              if (inner === "" || /^(\/\/.*|\/\*[\s\S]*?\*\/)$/.test(inner)) {
                findings.push(makeFinding(ctx, this, {
                  line: lineOf(n),
                  evidence: [`Empty catch at line ${lineOf(n)}: "${txt.slice(0, 60)}"`],
                  recommendation: "Log the error or handle it explicitly; avoid empty catch.",
                  root_cause: "Exception swallowed",
                  impact: "Failures hidden, debugging difficult.",
                }));
              }
            }
          }
        } catch {}
      } else {
        // regex fallback
        const re = /catch\s*\([^)]*\)\s*\{\s*\}/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(ctx.code))) {
          const line = ctx.code.slice(0, m.index).split("\n").length;
          findings.push(makeFinding(ctx, this, {
            line,
            evidence: ["Empty catch block via regex"],
            recommendation: "Handle the error.",
          }));
        }
      }
      return findings;
    },
  },
  {
    id: "BUG-002",
    title: "Floating promise without await/catch",
    category: "bug",
    severity: "medium",
    confidence: 0.72,
    languages: JS_LANGS,
    description: "Async call not awaited or handled; errors may be unhandled.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        // heuristics: line is a bare call to async-like function without await/return/.catch/.then assignment
        // We look for call statement like "fetch(", "doAsync(", etc without prefix
        // To reduce FP, only flag when we see a likely async callee pattern and semicolon end
        // This is low confidence; we check for `async` functions later via AST if possible
        if (/^(await|return|const|let|var|if|for|while)/.test(line)) continue;
        if (!/^\w+(\.\w+)*\s*\(.*\)\s*;?\s*$/.test(line)) continue;
        // skip obvious sync
        if (/console\.(log|error)|push|pop|setTimeout|setInterval/.test(line)) continue;
        // Only report if function name suggests async (heuristic to keep precision high)
        if (!/(fetch|request|save|load|read|write|send|update|delete|create|get|post|put|query|execute)/i.test(line)) continue;
        // Need more evidence: check if surrounding file has async/await usage at all -> then more likely floating promise
        // For now, skip to keep FP very low — instead rely on AST for explicit promise
      }
      // AST level: find expression_statement containing call_expression where call returns Promise-like without await
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            if (n.type === "expression_statement") {
              const call = n.namedChildren[0];
              if (!call || call.type !== "call_expression") continue;
              const callTxt = textOf(call, ctx.code);
              // parent is not await_expression and not variable assignment handling
              // expression_statement directly wrapping call => floating
              // Only flag if call name looks like async/promise-returning and not handled
              // Check if sibling contains .catch/.then handled? No, that's chained call, nested structure different
              if (/\.then\s*\(|\.catch\s*\(/.test(callTxt)) continue;
              // Heuristic: flag only if callee ends with Async or is known promise source
              if (!/(Async\b|fetch\s*\(|Promise\.)/.test(callTxt) && !callTxt.includes("await")) {
                // To keep high precision, only flag explicit `somethingAsync(` pattern
                if (!/Async\s*\(/.test(callTxt)) continue;
              }
              // Check if inside async function but not awaited -> still floating
              findings.push(makeFinding(ctx, this, {
                line: lineOf(n),
                evidence: [`Floating promise: "${callTxt.slice(0, 80)}" not awaited/handled`],
                recommendation: "Await the promise or add .catch() handling.",
                root_cause: "Unhandled promise",
                impact: "Unhandled rejection, silent failure.",
              }));
            }
          }
        } catch {}
      }
      return findings;
    },
  },
  {
    id: "BUG-003",
    title: "Unreachable code after return/throw",
    category: "bug",
    severity: "low",
    confidence: 0.85,
    languages: JS_LANGS,
    description: "Code after return/throw/break/continue in same block will never execute.",
    check(ctx) {
      const findings: Finding[] = [];
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            if (n.type === "statement_block") {
              const children = n.namedChildren;
              for (let i = 0; i < children.length - 1; i++) {
                const cur = children[i];
                if (["return_statement", "throw_statement"].includes(cur.type)) {
                  const next = children[i + 1];
                  // ignore if cur is inside if without else? Still unreachable after unconditional return
                  findings.push(makeFinding(ctx, this, {
                    line: lineOf(next),
                    evidence: [`Statement after ${cur.type} at line ${lineOf(cur)}`],
                    recommendation: "Remove unreachable code or restructure control flow.",
                    root_cause: "Control flow makes code unreachable",
                    impact: "Dead code, possible logic error.",
                  }));
                  break; // one per block
                }
              }
            }
          }
        } catch {}
      }
      return findings;
    },
  },
  {
    id: "BUG-004",
    title: "Suspicious == comparison (should be ===)",
    category: "bug",
    severity: "low",
    confidence: 0.78,
    languages: JS_LANGS,
    description: "Use of == / != may cause type-coercion bugs; prefer ===.",
    check(ctx) {
      // only for JS/TS non-lint strict: flag when comparing to null/undefined with == is intentional but still flag low
      // To keep FP low, only flag == with literals where coercion matters
      const findings: Finding[] = [];
      const re = /[^=!]==[^=]/;
      ctx.code.split("\n").forEach((line, idx) => {
        if (!re.test(line)) return;
        if (line.trim().startsWith("//")) return;
        // ignore == null as idiomatic
        if (/==\s*null/.test(line) || /==\s*undefined/.test(line)) return;
        findings.push(makeFinding(ctx, this, {
          line: idx + 1,
          evidence: [`Loose equality: "${line.trim().slice(0, 100)}"`],
          recommendation: "Use === / !== to avoid coercion.",
        }));
      });
      return findings;
    },
  },
  {
    id: "BUG-005",
    title: "Possible infinite loop",
    category: "bug",
    severity: "medium",
    confidence: 0.65,
    languages: JS_LANGS,
    description: "while(true) or for(;;) without clear break/return.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!/while\s*\(\s*true\s*\)|for\s*\(\s*;\s*;\s*\)/.test(line)) continue;
        // check next 15 lines for break/return
        const window = lines.slice(i, i + 20).join("\n");
        if (!/\bbreak\b|\breturn\b/.test(window)) {
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`Infinite loop without break: "${line.trim()}"`],
            recommendation: "Ensure loop has a reachable break/return or termination condition.",
          }));
        }
      }
      return findings;
    },
  },
];
