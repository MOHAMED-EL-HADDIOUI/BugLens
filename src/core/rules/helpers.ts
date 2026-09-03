import type { Finding } from "../findings/types.js";
import type { RuleContext } from "./types.js";
import { snippet } from "../parser/ast-utils.js";

export function makeFinding(
  ctx: RuleContext,
  rule: { id: string; title: string; category: Finding["category"]; severity: Finding["severity"]; confidence: number; description: string },
  opts: {
    line: number;
    column?: number;
    endLine?: number;
    code?: string;
    evidence: string[];
    recommendation: string;
    root_cause?: string;
    impact?: string;
    references?: string[];
    snippetNode?: { startPosition: { row: number }; endPosition: { row: number }; startIndex: number; endIndex: number } | null;
  }
): Finding {
  const code = opts.code ?? (opts.snippetNode ? ctx.code.slice(opts.snippetNode.startIndex, opts.snippetNode.endIndex).slice(0, 400) : ctx.code.split("\n")[opts.line - 1]?.trim().slice(0, 400));
  return {
    id: rule.id,
    category: rule.category,
    severity: rule.severity,
    confidence: rule.confidence,
    title: rule.title,
    file: ctx.relPath,
    line: opts.line,
    column: opts.column,
    endLine: opts.endLine,
    code,
    description: rule.description,
    root_cause: opts.root_cause,
    impact: opts.impact,
    evidence: opts.evidence,
    recommendation: opts.recommendation,
    references: opts.references,
    detectors: [rule.id],
    language: ctx.language,
  };
}

export function lineText(ctx: RuleContext, lineOneBased: number): string {
  return ctx.code.split("\n")[lineOneBased - 1] ?? "";
}
