import { readFileSync } from "node:fs";
import { relative } from "node:path";
import type { Finding } from "../../core/findings/types.js";
import { redactSecrets, shouldBlockFile } from "./redactor.js";

export interface AIContext {
  finding: Finding;
  codeSnippet: string;
  surroundingCode: string;
  imports: string;
  relatedTests: string[];
  fileContent: string;
  redacted: boolean;
  secretsRedacted: number;
  semantic?: {
    sources?: string;
    sinks?: string;
    paths?: string;
    callChain?: string;
    sanitizers?: string;
  };
}

function getSurrounding(code: string, lineOneBased: number, radius = 20): string {
  const lines = code.split("\n");
  const start = Math.max(0, lineOneBased - 1 - radius);
  const end = Math.min(lines.length, lineOneBased - 1 + radius + 1);
  return lines.slice(start, end).map((l, i) => `${String(start + i + 1).padStart(4)} │ ${l}`).join("\n");
}

function extractImports(code: string): string {
  return code.split("\n").filter((l) => /^\s*import\s+|^\s*from\s+|require\s*\(/.test(l)).slice(0, 10).join("\n");
}

export function buildContextForFinding(
  finding: Finding,
  root: string,
  allFiles?: { relPath: string; absPath: string }[]
): AIContext | null {
  if (shouldBlockFile(finding.file)) return null;

  let code: string;
  try {
    const f = allFiles?.find((x) => x.relPath === finding.file);
    const abs = f?.absPath ?? `${root}/${finding.file}`;
    code = readFileSync(abs, "utf8");
  } catch {
    code = finding.code ?? "";
  }

  const surrounding = getSurrounding(code, finding.line, 25);
  const imports = extractImports(code);
  const snippet = finding.code ?? code.split("\n")[finding.line - 1] ?? "";

  // redact
  const combined = `${snippet}\n${surrounding}\n${imports}`;
  const { redacted, count } = redactSecrets(combined);

  // if secrets were redacted, we still send the redacted version; count for logging
  const redactedSurrounding = redactSecrets(surrounding).redacted;
  const redactedSnippet = redactSecrets(snippet).redacted;

  // Semantic evidence (if available)
  let semantic: AIContext["semantic"] | undefined;
  if (finding.semantic) {
    const s = finding.semantic;
    semantic = {
      sources: s.sources?.map((n) => `${n.file}:${n.line} ${n.code.slice(0, 80)}`).join("\n"),
      sinks: s.sinks?.map((n) => `${n.file}:${n.line} ${n.code.slice(0, 80)}`).join("\n"),
      paths: s.paths?.map((p) => `source ${p.source.file}:${p.source.line} → sink ${p.sink.file}:${p.sink.line} via ${p.intermediates.map((i) => `${i.file}:${i.line}`).join(", ")}`).join("\n"),
      callChain: s.callChain?.map((c) => `${c.caller} → ${c.callee} (${c.file}:${c.line})`).join("\n"),
      sanitizers: s.sanitizers?.map((n) => `${n.file}:${n.line} ${n.code.slice(0, 80)}`).join("\n") || "none",
    };
  }

  const relatedTests: string[] = [];

  return {
    finding,
    codeSnippet: redactedSnippet,
    surroundingCode: redactedSurrounding,
    imports: redactSecrets(imports).redacted,
    relatedTests,
    fileContent: redactSecrets(code.slice(0, 8000)).redacted,
    redacted: count > 0,
    secretsRedacted: count,
    semantic,
  };
}

export function buildBatchContexts(findings: Finding[], root: string, allFiles?: { relPath: string; absPath: string }[]): AIContext[] {
  // limit to top findings to avoid token explosion - only send high/critical or high confidence
  const sorted = [...findings].sort((a, b) => {
    const rank = { critical: 5, high: 4, medium: 3, low: 2, info: 1 } as const;
    return rank[b.severity] - rank[a.severity] || b.confidence - a.confidence;
  });
  // send at most 15 findings to AI, prioritize high confidence critical/high
  const limited = sorted.slice(0, 15);
  const out: AIContext[] = [];
  for (const f of limited) {
    const ctx = buildContextForFinding(f, root, allFiles);
    if (ctx) out.push(ctx);
  }
  return out;
}
