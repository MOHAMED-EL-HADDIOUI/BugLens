import type { Rule } from "../types.js";
import type { Finding } from "../../findings/types.js";
import { makeFinding } from "../helpers.js";

const JS_LANGS = ["javascript", "typescript", "tsx"];

export const jsPerformanceRules: Rule[] = [
  {
    id: "PERF-001",
    title: "Potential N+1 query",
    category: "performance",
    severity: "medium",
    confidence: 0.72,
    languages: JS_LANGS,
    description: "Database query inside loop may cause N+1 performance problem.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      let inLoop = false;
      let loopStart = -1;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^\s*for\s*\(|^\s*while\s*\(|^\s*for\s+.*\s+of\s+|^\s*forEach\s*\(/.test(line)) {
          inLoop = true;
          loopStart = i;
        }
        if (inLoop && /query|findOne|findById|execute|fetch\s*\(/.test(line) && /await\s+/.test(line)) {
          if (i - loopStart < 30) {
            findings.push(makeFinding(ctx, this, {
              line: i + 1,
              evidence: [`Query inside loop (loop at ${loopStart + 1}): "${line.trim().slice(0, 100)}"`],
              recommendation: "Batch queries outside loop or use JOIN/eager loading.",
              root_cause: "Query in loop",
              impact: "O(n) database round-trips, slow at scale.",
            }));
            inLoop = false; // one per loop
          }
        }
        if (inLoop && /^\s*\}/.test(line) && i - loopStart > 3) {
          // heuristically end loop after closing brace far enough — keep simple
          // don't reset immediately; will reset on next loop
        }
      }
      return findings;
    },
  },
  {
    id: "PERF-002",
    title: "Unbounded collection growth",
    category: "performance",
    severity: "low",
    confidence: 0.65,
    languages: JS_LANGS,
    description: "Array push inside loop without bounds may grow unbounded.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (/\.push\s*\(/.test(lines[i]) && (lines[i - 1]?.includes("for") || lines[i - 2]?.includes("for") || lines.slice(Math.max(0, i - 5), i).some((l) => /for\s*\(|while\s*\(/.test(l)))) {
          // check if prior 5 lines have loop
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`push inside loop: "${lines[i].trim().slice(0, 100)}"`],
            recommendation: "Ensure collection is bounded or consider streaming/pagination.",
          }));
        }
      }
      return findings;
    },
  },
  {
    id: "PERF-003",
    title: "Blocking synchronous I/O",
    category: "performance",
    severity: "low",
    confidence: 0.68,
    languages: JS_LANGS,
    description: "Synchronous I/O blocks event loop.",
    check(ctx) {
      const findings: Finding[] = [];
      const syncPatterns = [/readFileSync|writeFileSync|execSync|existsSync/];
      ctx.code.split("\n").forEach((line, idx) => {
        for (const re of syncPatterns) {
          if (re.test(line) && !line.trim().startsWith("//")) {
            findings.push(makeFinding(ctx, this, {
              line: idx + 1,
              evidence: [`Sync API: "${line.trim().slice(0, 100)}"`],
              recommendation: "Use async variant (readFile, writeFile) to avoid blocking.",
            }));
            break;
          }
        }
      });
      return findings;
    },
  },
];
