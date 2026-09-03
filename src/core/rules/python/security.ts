import type { Rule } from "../types.js";
import { makeFinding } from "../helpers.js"
import type { Finding } from "../../findings/types.js";
import { walk, lineOf, textOf } from "../../parser/ast-utils.js";

const PY = ["python"];

export const pySecurityRules: Rule[] = [
  {
    id: "SEC-PY-001",
    title: "Hardcoded secret (Python)",
    category: "security",
    severity: "critical",
    confidence: 0.90,
    languages: PY,
    description: "Hardcoded credential in Python source.",
    check(ctx) {
      const findings: Finding[] = [];
      const pats = [
        { re: /AKIA[0-9A-Z]{16}/, label: "AWS key" },
        { re: /(?:api[_-]?key|password|secret|token)\s*=\s*['"][^'"]{8,}['"]/i, label: "secret assignment" },
        { re: /ghp_[A-Za-z0-9]{36,}/, label: "GitHub PAT" },
        { re: /-----BEGIN.*PRIVATE KEY-----/, label: "private key" },
      ];
      ctx.code.split("\n").forEach((line, idx) => {
        if (/os\.getenv|getenv|environ/.test(line)) return;
        for (const p of pats) {
          if (p.re.test(line) && !/example|placeholder|changeme|xxx/i.test(line)) {
            findings.push(makeFinding(ctx, this, {
              line: idx + 1,
              evidence: [`Pattern ${p.label}: "${line.trim().slice(0, 100)}"`],
              recommendation: "Use environment variables or secret manager.",
            }));
            break;
          }
        }
      });
      return findings;
    },
  },
  {
    id: "SEC-PY-002",
    title: "SQL injection (Python)",
    category: "security",
    severity: "high",
    confidence: 0.85,
    languages: PY,
    description: "SQL query built via f-string or string formatting with variables.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      const sqlKw = /\b(SELECT|INSERT|UPDATE|DELETE)\b/i;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!sqlKw.test(line)) continue;
        const isFString = /f['"].*SELECT/i.test(line) || /f['"].*\{.*\}/.test(line) && sqlKw.test(line);
        const isFormat = /\.format\s*\(/.test(line) && sqlKw.test(line);
        const isConcat = /SELECT/i.test(line) && /\+/.test(line);
        const isPercent = /SELECT/i.test(line) && /%\s*\(/.test(line) || /%\s*\w+/.test(line);
        if (isFString || isFormat || isConcat) {
          // check if using parameterized cursor.execute second arg -> safe; if two args, less risky
          if (/execute\s*\(.*,\s*\(/.test(line) || /execute\s*\(.*,\s*\[/.test(line)) continue;
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`SQL concatenated/interpolated: "${line.trim().slice(0, 120)}"`],
            recommendation: "Use parameterized queries: cursor.execute('SELECT * FROM t WHERE id=%s', (id,))",
            root_cause: "String interpolation in SQL",
            impact: "SQL injection",
          }));
        }
      }
      // AST: detect f-string with SQL inside call to execute
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            // Python tree-sitter: formatted string?
          }
        } catch {}
      }
      return findings;
    },
  },
  {
    id: "SEC-PY-003",
    title: "Command injection (Python)",
    category: "security",
    severity: "high",
    confidence: 0.87,
    languages: PY,
    description: "Shell execution with variable input (os.system, subprocess).",
    check(ctx) {
      const findings: Finding[] = [];
      const re = /(os\.system|subprocess\.(call|run|Popen|check_output))\s*\(/;
      ctx.code.split("\n").forEach((line, idx) => {
        if (!re.test(line)) return;
        const hasVar = /\{|\+\s*|\binput\b|\brequest\b|\buser\b/.test(line);
        const isLiteralOnly = /\(\s*['"][^'"]*['"]\s*\)/.test(line) && !hasVar;
        if (isLiteralOnly) return;
        findings.push(makeFinding(ctx, this, {
          line: idx + 1,
          evidence: [`Shell execution with dynamic input: "${line.trim().slice(0, 120)}"`],
          recommendation: "Use subprocess with argument list and shell=False; sanitize inputs.",
        }));
      });
      return findings;
    },
  },
  {
    id: "SEC-PY-004",
    title: "Use of eval/exec (Python)",
    category: "security",
    severity: "high",
    confidence: 0.92,
    languages: PY,
    description: "eval/exec executes arbitrary code.",
    check(ctx) {
      const findings: Finding[] = [];
      ctx.code.split("\n").forEach((line, idx) => {
        if (/\beval\s*\(|\bexec\s*\(/.test(line) && !line.trim().startsWith("#")) {
          findings.push(makeFinding(ctx, this, {
            line: idx + 1,
            evidence: [`Dynamic execution: "${line.trim().slice(0, 100)}"`],
            recommendation: "Avoid eval/exec; use ast.literal_eval or safe alternatives.",
          }));
        }
      });
      return findings;
    },
  },
  {
    id: "SEC-PY-005",
    title: "Path traversal (Python)",
    category: "security",
    severity: "medium",
    confidence: 0.75,
    languages: PY,
    description: "File operation with unsanitized user input.",
    check(ctx) {
      const findings: Finding[] = [];
      const sink = /(open\s*\(|os\.path\.join\s*\(|pathlib)/;
      ctx.code.split("\n").forEach((line, idx) => {
        if (!sink.test(line)) return;
        if (/\brequest\b|\binput\b|\buser\b/.test(line) && (line.includes("+") || line.includes("join"))) {
          findings.push(makeFinding(ctx, this, {
            line: idx + 1,
            evidence: [`File path with user input: "${line.trim().slice(0, 100)}"`],
            recommendation: "Normalize and validate path against allowlist.",
          }));
        }
      });
      return findings;
    },
  },
];
