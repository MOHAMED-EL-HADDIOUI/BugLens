import type { Rule } from "../types.js";
import type { Finding } from "../../findings/types.js";
import { makeFinding } from "../helpers.js";

// Generic high-confidence rules that apply to any language via regex fallback
// Each rule declares languages explicitly so registry can route.

const GENERIC_LANGS = ["java", "go", "rust", "c", "cpp", "csharp", "php", "kotlin", "swift"];

export const genericSecurityRules: Rule[] = [
  {
    id: "SEC-GEN-001",
    title: "Hardcoded secret (generic)",
    category: "security",
    severity: "critical",
    confidence: 0.85,
    languages: GENERIC_LANGS,
    description: "Potential hardcoded credential detected.",
    check(ctx) {
      const findings: Finding[] = [];
      const pats = [
        { re: /AKIA[0-9A-Z]{16}/, label: "AWS Access Key" },
        { re: /ghp_[A-Za-z0-9]{36,}/, label: "GitHub PAT" },
        { re: /(?:api[_-]?key|password|passwd|secret|token)\s*[:=]\s*["'][^"']{8,}["']/i, label: "secret assignment" },
        { re: /-----BEGIN (?:RSA )?PRIVATE KEY-----/, label: "Private key" },
        { re: /sk_(live|test)_[A-Za-z0-9]{16,}/, label: "Stripe key" },
      ];
      ctx.code.split("\n").forEach((line, idx) => {
        if (/os\.getenv|System\.getenv|process\.env|ENVIROMENT|getenv/.test(line)) return;
        for (const p of pats) {
          if (p.re.test(line) && !/example|placeholder|changeme|xxx/i.test(line)) {
            findings.push(makeFinding(ctx, this, {
              line: idx + 1,
              evidence: [`Pattern ${p.label}: "${line.trim().slice(0, 100)}"`],
              recommendation: "Move secret to environment variable/secret manager.",
              root_cause: "Hardcoded credential",
              impact: "Credential leakage",
            }));
            break;
          }
        }
      });
      return findings;
    },
  },
  {
    id: "SEC-GEN-002",
    title: "Potential SQL injection (generic)",
    category: "security",
    severity: "high",
    confidence: 0.80,
    languages: GENERIC_LANGS,
    description: "SQL query built via string concatenation/interpolation.",
    check(ctx) {
      const findings: Finding[] = [];
      const sqlKw = /\b(SELECT|INSERT|UPDATE|DELETE)\b/i;
      ctx.code.split("\n").forEach((line, idx) => {
        if (!sqlKw.test(line)) return;
        const hasConcat = /\+/.test(line) || /\.\s*\$/.test(line) || /\$\{/.test(line) || /String\.format|fmt\.Sprintf|format!\s*\(|sprintf\s*\(/i.test(line) || /\+\s*"/.test(line);
        const hasVar = /\b(id|user|name|query|input|param)\b/i.test(line) || /\$\w+/.test(line);
        if (hasConcat && hasVar) {
          // ignore parameterized examples with ?
          if (/\?\s*[,\)]/.test(line) || /%s/.test(line)) return;
          findings.push(makeFinding(ctx, this, {
            line: idx + 1,
            evidence: [`SQL concat/interpolation: "${line.trim().slice(0, 120)}"`],
            recommendation: "Use parameterized queries / prepared statements.",
          }));
          return;
        }
        // also detect format strings with SQL
        if (sqlKw.test(line) && /String\.format|fmt\.Sprintf|\.Format|format!\s*\(|sprintf\s*\(/i.test(line) && hasVar) {
          findings.push(makeFinding(ctx, this, {
            line: idx + 1,
            evidence: [`SQL via format: "${line.trim().slice(0, 120)}"`],
            recommendation: "Use parameterized queries.",
          }));
        }
      });
      return findings;
    },
  },
  {
    id: "SEC-GEN-003",
    title: "Command injection (generic)",
    category: "security",
    severity: "high",
    confidence: 0.82,
    languages: GENERIC_LANGS,
    description: "Shell execution with variable input.",
    check(ctx) {
      const findings: Finding[] = [];
      const re = /(Runtime\.exec|ProcessBuilder|exec\.Command|os\.exec|Command(::|\.)new|shell_exec|popen|system\s*\(|exec\s*\()/i;
      ctx.code.split("\n").forEach((line, idx) => {
        if (!re.test(line)) return;
        if (/\b(input|user|query|param|request|cmd)\b/i.test(line) || line.includes("+") || line.includes(".") || line.includes("${") || /\$\w+/.test(line)) {
          findings.push(makeFinding(ctx, this, {
            line: idx + 1,
            evidence: [`Shell execution with variable: "${line.trim().slice(0, 120)}"`],
            recommendation: "Validate and sanitize inputs, avoid shell.",
          }));
        }
      });
      return findings;
    },
  },
  {
    id: "SEC-GEN-004",
    title: "Use of weak crypto / insecure random (generic)",
    category: "security",
    severity: "medium",
    confidence: 0.70,
    languages: GENERIC_LANGS,
    description: "Insecure randomness or weak crypto detected.",
    check(ctx) {
      const findings: Finding[] = [];
      ctx.code.split("\n").forEach((line, idx) => {
        if (/Math\.random|rand\.(Int|Intn|Float|Seed)|rand\(\)|Random\(\)|insecure/i.test(line) && /(token|password|secret|key|auth)/i.test(line)) {
          findings.push(makeFinding(ctx, this, {
            line: idx + 1,
            evidence: [`Weak random near security term: "${line.trim().slice(0, 100)}"`],
            recommendation: "Use cryptographically secure RNG.",
          }));
        }
        // also flag rand.Int() etc near token even without explicit weak pattern
        if (/rand\.(Int|Intn|Float)/.test(line) && /token/i.test(ctx.code.split("\n").slice(Math.max(0, idx - 2), idx + 3).join(" "))) {
          findings.push(makeFinding(ctx, this, {
            line: idx + 1,
            evidence: [`Go weak random for token: "${line.trim().slice(0, 100)}"`],
            recommendation: "Use crypto/rand for security tokens.",
          }));
        }
        if (/MD5|SHA1/i.test(line) && !line.includes("SHA256") && !line.includes("SHA-512")) {
          // only flag if used for password/hashing
          if (/hash|password|digest/i.test(line)) {
            findings.push(makeFinding(ctx, this, {
              line: idx + 1,
              evidence: [`Weak hash: "${line.trim().slice(0, 100)}"`],
              recommendation: "Use SHA-256 or stronger.",
            }));
          }
        }
      });
      return findings;
    },
  },
];
