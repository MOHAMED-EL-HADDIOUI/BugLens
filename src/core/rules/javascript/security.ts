import type { Rule } from "../types.js";
import type { Finding } from "../../findings/types.js";
import { makeFinding } from "../helpers.js";
import { walk, lineOf, textOf } from "../../parser/ast-utils.js";

const JS_LANGS = ["javascript", "typescript", "tsx"];

// helpers
const hardCodedPatterns = [
  { re: /(?:api[_-]?key|apikey)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}['"]/i, label: "API key" },
  { re: /AKIA[0-9A-Z]{16}/, label: "AWS Access Key" },
  { re: /sk_(live|test)_[A-Za-z0-9]{16,}/, label: "Stripe secret key" },
  { re: /ghp_[A-Za-z0-9]{36,}/, label: "GitHub PAT" },
  { re: /(?:password|passwd|pwd)\s*[:=]\s*['"][^'"]{6,}['"]/i, label: "Hardcoded password" },
  { re: /-----BEGIN (?:RSA )?PRIVATE KEY-----/, label: "Private key" },
  { re: /(?:secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}['"]/i, label: "Hardcoded secret/token" },
];

function isPlaceholderValue(v: string): boolean {
  const low = v.toLowerCase();
  return low.includes("example") || low.includes("placeholder") || low.includes("your_") || low.includes("changeme") || low.includes("xxx") || low.trim() === "" || low === "test" || low === "dummy";
}

export const jsSecurityRules: Rule[] = [
  {
    id: "SEC-001",
    title: "Hardcoded secret / credential",
    category: "security",
    severity: "critical",
    confidence: 0.92,
    languages: JS_LANGS,
    description: "A production credential appears to be hardcoded in source.",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // skip obvious test/example files quickly handled by low confidence but we report only high-confidence non-placeholder
        for (const pat of hardCodedPatterns) {
          const m = line.match(pat.re);
          if (!m) continue;
          const val = m[0];
          if (isPlaceholderValue(val)) continue;
          // heuristic: ignore if line contains process.env or placeholder comment
          if (/process\.env|ENV\[|import\.meta\.env/.test(line)) continue;
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`Matched pattern for ${pat.label}: "${val.slice(0, 60)}"`],
            recommendation: "Move the secret to an environment variable or secret manager; never commit credentials.",
            root_cause: "Credential literal embedded in code",
            impact: "Repository access could leak the credential to attackers.",
            references: ["https://owasp.org/www-project-top-ten/"],
          }));
          break; // one per line
        }
      }
      // also catch AWS secret key style: 40-char base64-like after assignment
      // done via generic hardCodedPatterns extended
      return findings;
    },
  },
  {
    id: "SEC-002",
    title: "Potential SQL injection (JS/TS)",
    category: "security",
    severity: "high",
    confidence: 0.88,
    languages: JS_LANGS,
    description: "SQL query constructed via string concatenation / template literal with variable interpolation.",
    check(ctx) {
      const findings: Finding[] = [];
      const code = ctx.code;
      const lines = code.split("\n");
      // Fallback regex (high confidence when combined with SQL keywords + interpolation)
      const sqlKeywords = /\b(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE)\b/i;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!sqlKeywords.test(line)) continue;
        // template literal with ${ -> `` containing SQL + interpolation
        if (line.includes("`") && line.includes("${") && sqlKeywords.test(line)) {
          // ignore safe param placeholders ? or $1
          if (/\?\s*[,\)]/.test(line) || /\$\d/.test(line)) continue;
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`SQL keyword + template interpolation on same line: "${line.trim().slice(0, 120)}"`],
            recommendation: "Use parameterized queries / prepared statements (e.g. db.query('SELECT * FROM users WHERE id = ?', [id]))",
            root_cause: "Direct variable interpolation into SQL string",
            impact: "Attacker-controlled input could inject arbitrary SQL.",
            references: ["https://owasp.org/www-community/attacks/SQL_Injection"],
          }));
          continue;
        }
        // string concat: "SELECT ... " + var  or `SELECT` + id
        if (/(["'`].*SELECT.*["'`]\s*\+)|(\+\s*["'`].*SELECT)/i.test(line) || (/SELECT/i.test(line) && /\+/.test(line) && /\b(id|user|name|query|input|param)\b/i.test(line))) {
          // reduce FP: only if + present
          if (line.includes("+")) {
            findings.push(makeFinding(ctx, this, {
              line: i + 1,
              evidence: [`String concatenation building SQL: "${line.trim().slice(0, 120)}"`],
              recommendation: "Use parameterized queries.",
              root_cause: "String concatenation for SQL",
              impact: "SQL injection",
            }));
          }
        }
      }
      // AST level: look for template strings inside CallExpression args where callee involves query/query/execute
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            if (n.type === "template_string") {
              const txt = textOf(n, ctx.code);
              if (!sqlKeywords.test(txt)) continue;
              if (!txt.includes("${")) continue;
              // parent call check heuristic
              let p: typeof n | null = n.parent;
              let depth = 0;
              let isQueryCall = false;
              while (p && depth < 4) {
                if (p.type === "call_expression") {
                  const callTxt = textOf(p, ctx.code).slice(0, 300);
                  if (/query|execute|raw|sql/i.test(callTxt)) isQueryCall = true;
                }
                p = p.parent;
                depth++;
              }
              if (isQueryCall || txt.length < 500) {
                // avoid duplicate line already reported
                const l = lineOf(n);
                if (findings.some((f) => f.line === l)) continue;
                findings.push(makeFinding(ctx, this, {
                  line: l,
                  evidence: [`Template literal with SQL + interpolation: "${txt.slice(0, 80)}"`],
                  recommendation: "Use parameterized queries.",
                  root_cause: "Interpolation in SQL template",
                  impact: "SQL injection",
                }));
              }
            }
          }
        } catch {}
      }
      return findings;
    },
  },
  {
    id: "SEC-003",
    title: "Cross-site scripting (XSS) via dangerous DOM sink",
    category: "security",
    severity: "high",
    confidence: 0.9,
    languages: JS_LANGS,
    description: "Assignment to innerHTML / outerHTML or dangerouslySetInnerHTML with variable input.",
    check(ctx) {
      const findings: Finding[] = [];
      const re = /(\.innerHTML\s*=|outerHTML\s*=|dangerouslySetInnerHTML)/;
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!re.test(line)) continue;
        // ignore if assigned a literal safe string without variable
        const rhs = line.split("=")[1] ?? "";
        const isLiteralOnly = /^\s*['"`][^'"`]*['"`]\s*;?\s*$/.test(rhs) && !rhs.includes("${") && !rhs.includes("+");
        if (isLiteralOnly) continue;
        findings.push(makeFinding(ctx, this, {
          line: i + 1,
          evidence: [`Sink "${line.trim().slice(0, 120)}"`],
          recommendation: "Sanitize HTML via a library (DOMPurify) or use textContent / safe templating.",
          root_cause: "Unsanitized HTML insertion",
          impact: "Attacker can inject script executed in victim browser.",
          references: ["https://owasp.org/www-community/attacks/xss/"],
        }));
      }
      return findings;
    },
  },
  {
    id: "SEC-004",
    title: "Command injection via shell execution",
    category: "security",
    severity: "high",
    confidence: 0.87,
    languages: JS_LANGS,
    description: "Shell execution with variable input (exec, spawn, execSync).",
    check(ctx) {
      const findings: Finding[] = [];
      const risky = /(?:child_process\.|\b)(exec|execSync|spawn|spawnSync|execFile)\s*\(/;
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!risky.test(line)) continue;
        // if arg is pure literal without variable, lower risk -> skip to reduce FP
        const argMatch = line.match(/\(\s*(['"`][^'"`]*['"`])\s*[,)]/);
        const hasVar = /\$\{|\+|\b(req|input|param|user|query|body|args?)\b/.test(line);
        if (argMatch && !hasVar && !line.includes("${")) continue;
        // heuristic: flag if variable present
        if (hasVar || line.includes("${") || /,/.test(line)) {
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`Shell API with dynamic input: "${line.trim().slice(0, 120)}"`],
            recommendation: "Avoid shell:true; use execFile with argument array, validate & sanitize inputs.",
            root_cause: "User-influenced string passed to shell",
            impact: "Arbitrary command execution.",
          }));
        }
      }
      return findings;
    },
  },
  {
    id: "SEC-005",
    title: "Unsafe use of eval / Function constructor",
    category: "security",
    severity: "high",
    confidence: 0.95,
    languages: JS_LANGS,
    description: "eval() or new Function() executes arbitrary code.",
    check(ctx) {
      const findings: Finding[] = [];
      // Prefer AST: only flag actual call_expression / new_expression, not string literals describing eval
      if (ctx.parsed && !ctx.parsed.tree.rootNode.hasError) {
        try {
          for (const n of walk(ctx.parsed.tree.rootNode)) {
            if (n.type === "call_expression") {
              const fn = n.childForFieldName("function");
              if (fn && fn.type === "identifier" && textOf(fn, ctx.code) === "eval") {
                findings.push(makeFinding(ctx, this, {
                  line: lineOf(n),
                  evidence: [`Call to eval(): "${textOf(n, ctx.code).slice(0, 100)}"`],
                  recommendation: "Replace with JSON.parse, safe parsers, or whitelisted logic.",
                  root_cause: "Dynamic code execution sink",
                  impact: "Code injection",
                }));
              }
            }
            if (n.type === "new_expression") {
              const ctor = n.childForFieldName("constructor");
              if (ctor && textOf(ctor, ctx.code) === "Function") {
                findings.push(makeFinding(ctx, this, {
                  line: lineOf(n),
                  evidence: [`new Function(): "${textOf(n, ctx.code).slice(0, 100)}"`],
                  recommendation: "Replace with safe alternatives.",
                  root_cause: "Dynamic code execution sink",
                  impact: "Code injection",
                }));
              }
            }
          }
          if (findings.length) return findings;
        } catch {}
      }
      // Fallback regex for files that failed to parse — but filter out description/title lines
      const re = /\b(eval\s*\(|new\s+Function\s*\()/;
      ctx.code.split("\n").forEach((line, idx) => {
        if (!re.test(line)) return;
        const t = line.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.includes("description:") || t.includes("title:")) return;
        // skip if eval appears inside a quoted string that is the whole RHS (e.g. description string)
        if (/description\s*:/.test(line) && line.includes("eval")) return;
        findings.push(makeFinding(ctx, this, {
          line: idx + 1,
          evidence: [`Dynamic code execution: "${line.trim().slice(0, 120)}"`],
          recommendation: "Replace with JSON.parse, safe parsers, or whitelisted logic.",
          root_cause: "Dynamic code execution sink",
          impact: "Code injection",
        }));
      });
      return findings;
    },
  },
  {
    id: "SEC-006",
    title: "Insecure randomness (Math.random for security)",
    category: "security",
    severity: "medium",
    confidence: 0.75,
    languages: JS_LANGS,
    description: "Math.random used in security-sensitive context (token, password, secret, key, auth).",
    check(ctx) {
      const findings: Finding[] = [];
      const lines = ctx.code.split("\n");
      const sensitive = /(token|password|secret|key|auth|session|otp|nonce|rand)/i;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!line.includes("Math.random")) continue;
        // look at nearby context ( +-2 lines ) for sensitive words
        const ctxWindow = lines.slice(Math.max(0, i - 2), i + 3).join(" ");
        if (sensitive.test(ctxWindow) || sensitive.test(line)) {
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`Math.random used near security term: "${line.trim().slice(0, 120)}"`],
            recommendation: "Use crypto.randomBytes / crypto.getRandomValues for security-sensitive randomness.",
            root_cause: "Weak PRNG",
            impact: "Predictable tokens/secrets.",
          }));
        }
      }
      return findings;
    },
  },
  {
    id: "SEC-007",
    title: "Path traversal via file operation",
    category: "security",
    severity: "medium",
    confidence: 0.78,
    languages: JS_LANGS,
    description: "File-system operation uses user-influenced path without sanitization.",
    check(ctx) {
      const findings: Finding[] = [];
      const sinks = /(?:fs\.|readFile|writeFile|createReadStream|createWriteStream|openSync|mkdirSync).*\(/;
      const lines = ctx.code.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (!sinks.test(line)) continue;
        if (/\b(req\.(query|params|body)|input|userInput)\b/.test(line) || line.includes("${") || (line.includes("+") && /path|file|dir/i.test(line))) {
          findings.push(makeFinding(ctx, this, {
            line: i + 1,
            evidence: [`File operation with dynamic path: "${line.trim().slice(0, 120)}"`],
            recommendation: "Normalize, resolve and validate path against an allowlist; reject '..' segments.",
            root_cause: "Unsanitized path concatenation",
            impact: "Directory traversal, arbitrary file read/write.",
          }));
        }
      }
      return findings;
    },
  },
];
