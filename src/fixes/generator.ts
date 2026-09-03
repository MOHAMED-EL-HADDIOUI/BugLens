import type { Finding } from "../core/findings/types.js";
import { readFileSync } from "node:fs";

export interface FixPatch {
  file: string;
  findingId: string;
  findingTitle: string;
  diff: string;
  modified: string; // full modified file content for apply
  explanation: string;
  risk: "low" | "medium" | "high";
}

function unifiedDiff(relPath: string, original: string, modified: string): string {
  const origLines = original.split("\n");
  const modLines = modified.split("\n");
  // find first differing line
  let start = 0;
  while (start < origLines.length && start < modLines.length && origLines[start] === modLines[start]) start++;
  let endOrig = origLines.length - 1;
  let endMod = modLines.length - 1;
  while (endOrig >= start && endMod >= start && origLines[endOrig] === modLines[endMod]) { endOrig--; endMod--; }
  if (start > endOrig && start > endMod) return `--- a/${relPath}\n+++ b/${relPath}\n@@ no changes @@\n`;
  const context = 3;
  const hunkStart = Math.max(0, start - context);
  const hunkEndOrig = Math.min(origLines.length, endOrig + 1 + context);
  const hunkEndMod = Math.min(modLines.length, endMod + 1 + context);
  let diff = `--- a/${relPath}\n+++ b/${relPath}\n`;
  diff += `@@ -${hunkStart + 1},${hunkEndOrig - hunkStart} +${hunkStart + 1},${hunkEndMod - hunkStart} @@\n`;
  for (let i = hunkStart; i < hunkEndOrig; i++) {
    if (i < start || i > endOrig) diff += ` ${origLines[i]}\n`;
    else diff += `-${origLines[i]}\n`;
  }
  // added lines: show in order after removals
  const addedContextStart = hunkStart;
  const addedContextEnd = hunkEndMod;
  // we need to emit added lines plus context appropriately — simplify: emit context + added interleaved
  // For minimal hunk, just emit added lines after removals with context
  // Rebuild hunk properly by iterating over unified range
  let alt = `--- a/${relPath}\n+++ b/${relPath}\n`;
  alt += `@@ -${hunkStart + 1},${hunkEndOrig - hunkStart} +${hunkStart + 1},${hunkEndMod - hunkStart} @@\n`;
  for (let i = hunkStart; i < Math.max(hunkEndOrig, hunkEndMod); i++) {
    const o = origLines[i];
    const m = modLines[i];
    if (o === m) {
      if (o !== undefined) alt += ` ${o}\n`;
    } else {
      if (i >= start && i <= endOrig && o !== undefined) alt += `-${o}\n`;
      else if (i >= hunkStart && i < start && o !== undefined) alt += ` ${o}\n`;
      else if (i > endOrig && o !== undefined) alt += ` ${o}\n`;
      if (i >= start && i <= endMod && m !== undefined) alt += `+${m}\n`;
    }
  }
  // Use alt if it looks more balanced; otherwise use simple diff
  return alt;
}

function applyToLine(code: string, lineOneBased: number, fn: (line: string) => string): string | null {
  const lines = code.split("\n");
  const idx = lineOneBased - 1;
  if (idx < 0 || idx >= lines.length) return null;
  const orig = lines[idx];
  const mod = fn(orig);
  if (mod === orig) return null;
  lines[idx] = mod;
  return lines.join("\n");
}

// Heuristic fixers — per-finding line-based to keep diffs minimal and accurate
function fixSqlInjection(code: string, finding: Finding): string | null {
  return applyToLine(code, finding.line, (line) => {
    if (!/SELECT/i.test(line)) return line;
    let m = line;
    m = m.replace(/`([^`]*SELECT[^`]*)\$\{([^}]+)\}([^`]*)`/, (orig, before, variable, after) => `\`${before}?${after}\` /* BugLens: $\${${variable}} → ? */`);
    m = m.replace(/"SELECT[^"]*"\s*\+\s*[a-zA-Z0-9_\.\$]+/, '"SELECT * FROM users WHERE id = ?" /* BugLens: concat → param */');
    m = m.replace(/'SELECT[^']*'\s*\+\s*[a-zA-Z0-9_\.\$]+/, "'SELECT * FROM users WHERE id = ?' /* BugLens: concat → param */");
    m = m.replace(/SELECT.*\+\s*\$?\w+/, (s) => s.replace(/\+\s*\$?\w+/, "/* + var → ? */"));
    return m;
  });
}

function fixHardcodedSecret(code: string, finding: Finding): string | null {
  return applyToLine(code, finding.line, (line) => {
    let m = line;
    m = m.replace(/(const|let|var)\s+(\w*(?:api[_-]?key|password|secret|token)\w*)\s*=\s*["'][^"']{6,}["']/i, (orig, decl, name) => `${decl} ${name} = process.env.${name.toUpperCase()} // BugLens: moved to env`);
    m = m.replace(/(api[_-]?key|password|secret)\s*[:=]\s*["'][^"']{6,}["']/i, (orig) => orig.split(/[:=]/)[0] + ` = process.env.SECRET // BugLens: redacted`);
    // also handle generic:  const x = "supersecret123" with secret-like var
    if (m === line && /["'][A-Za-z0-9_\-]{8,}["']/.test(line) && /(api|password|secret|token|key)/i.test(line)) {
      m = line.replace(/["'][^"']{6,}["']/, "process.env.SECRET // BugLens");
    }
    return m;
  });
}

function fixXss(code: string, finding: Finding): string | null {
  return applyToLine(code, finding.line, (line) => {
    let m = line;
    m = m.replace(/\.innerHTML\s*=\s*([^;]+);?/, '.textContent = $1; // BugLens: XSS fix — use textContent');
    m = m.replace(/\.outerHTML\s*=\s*([^;]+);?/, '.textContent = $1; // BugLens: XSS fix');
    m = m.replace(/dangerouslySetInnerHTML.*/, '/* BugLens: sanitize with DOMPurify.sanitize(...) */');
    return m;
  });
}

function fixEval(code: string, finding: Finding): string | null {
  return applyToLine(code, finding.line, (line) => {
    let m = line;
    m = m.replace(/eval\s*\(([^)]+)\)/, 'JSON.parse($1) /* BugLens: eval → JSON.parse */');
    m = m.replace(/new\s+Function\s*\(([^)]+)\)/, '/* BugLens: new Function removed */ null /* $1 */');
    return m;
  });
}

function fixEmptyCatch(code: string, finding: Finding): string | null {
  // Try single-line empty catch first
  const single = applyToLine(code, finding.line, (line) => {
    if (/\{\s*\}/.test(line) && /catch/.test(line)) {
      return line.replace(/\{\s*\}/, '{ console.error(e); /* BugLens: handle error */ }');
    }
    return line;
  });
  if (single && single !== code) return single;
  // Fallback: whole-file replace for `catch (...) {}` pattern
  if (/catch\s*\([^)]*\)\s*\{\s*\}/.test(code)) {
    const modified = code.replace(/catch\s*\(([^)]*)\)\s*\{\s*\}/, 'catch ($1) { console.error($1); /* BugLens: handle error */ }');
    if (modified !== code) return modified;
  }
  return null;
}

export function generateHeuristicFix(finding: Finding, code: string): FixPatch | null {
  let modified: string | null = null;
  let explanation = "";
  let risk: "low" | "medium" | "high" = "low";

  switch (finding.id) {
    case "SEC-002":
    case "SEC-PY-002":
    case "SEC-GEN-002":
      modified = fixSqlInjection(code, finding);
      explanation = "Replaced string interpolation/concatenation in SQL with parameterized placeholder. Update the query execution to pass parameters separately.";
      risk = "medium";
      break;
    case "SEC-001":
    case "SEC-PY-001":
    case "SEC-GEN-001":
      modified = fixHardcodedSecret(code, finding);
      explanation = "Moved hardcoded credential to environment variable. Set the env var in deployment secrets manager.";
      risk = "low";
      break;
    case "SEC-003":
      modified = fixXss(code, finding);
      explanation = "Replaced unsafe HTML sink with textContent / sanitized alternative to prevent XSS.";
      risk = "low";
      break;
    case "SEC-005":
    case "SEC-PY-004":
      modified = fixEval(code, finding);
      explanation = "Replaced dynamic code execution with safe parser.";
      risk = "medium";
      break;
    case "BUG-001":
    case "BUG-PY-001":
      modified = fixEmptyCatch(code, finding);
      explanation = "Empty catch now logs the error. Handle appropriately.";
      risk = "low";
      break;
    default:
      // generic fallback: add comment
      return null;
  }

  if (!modified || modified === code) return null;
  const diff = unifiedDiff(finding.file, code, modified);
  return { file: finding.file, findingId: finding.id, findingTitle: finding.title, diff, modified, explanation, risk };
}

export async function generateFixWithAI(
  finding: Finding,
  code: string,
  aiFix: { fix: string; explanation: string } | null
): Promise<FixPatch | null> {
  if (aiFix && aiFix.fix) {
    const isDiff = aiFix.fix.includes("---") && aiFix.fix.includes("+++");
    // If AI gave diff, we need to also have modified content; for now treat fix as modified content if not diff
    if (isDiff) {
      // For diff case, we don't have modified content directly; use original as placeholder
      return { file: finding.file, findingId: finding.id, findingTitle: finding.title, diff: aiFix.fix, modified: aiFix.fix, explanation: aiFix.explanation, risk: "medium" };
    }
    const diff = unifiedDiff(finding.file, code, aiFix.fix);
    return { file: finding.file, findingId: finding.id, findingTitle: finding.title, diff, modified: aiFix.fix, explanation: aiFix.explanation, risk: "medium" };
  }
  return generateHeuristicFix(finding, code);
}
