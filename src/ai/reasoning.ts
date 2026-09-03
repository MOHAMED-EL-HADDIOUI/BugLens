import type { Finding } from "../core/findings/types.js";
import type { AIProvider } from "./providers/types.js";
import { createProvider } from "./providers/index.js";
import type { ProviderConfig } from "./providers/types.js";
import { buildBatchContexts } from "./context/builder.js";
import { PROMPTS, fillTemplate } from "./prompts/index.js";

export interface VerificationResult {
  findingId: string;
  verdict: "confirmed" | "likely" | "uncertain" | "false_positive";
  confidence: number;
  reasoning: string;
  isExploitable?: boolean;
  suggestedSeverity?: string;
}

export interface AIReasoningOptions {
  providerConfig: ProviderConfig;
  root: string;
  allFiles?: { relPath: string; absPath: string }[];
  enabled?: boolean;
}

export class AIReasoningEngine {
  private provider: AIProvider | null = null;
  private cfg: ProviderConfig;

  constructor(cfg: ProviderConfig) {
    this.cfg = cfg;
    if (cfg.provider) {
      try { this.provider = createProvider(cfg); } catch { this.provider = null; }
    }
  }

  isEnabled(): boolean {
    return !!this.provider && this.provider.isConfigured();
  }

  async verifyFindings(findings: Finding[], root: string, allFiles?: { relPath: string; absPath: string }[]): Promise<Map<string, VerificationResult>> {
    const out = new Map<string, VerificationResult>();
    if (!this.provider || !this.isEnabled()) return out;
    const contexts = buildBatchContexts(findings, root, allFiles);
    for (const ctx of contexts) {
      const prompt = fillTemplate(PROMPTS.verification, {
        findingJson: JSON.stringify(ctx.finding, null, 2),
        file: ctx.finding.file,
        line: String(ctx.finding.line),
        code: ctx.surroundingCode.slice(0, 4000),
      });
      try {
        const resp = await this.provider.chat(
          [{ role: "system", content: "You are BugLens verifier. Return only JSON." }, { role: "user", content: prompt }],
          { jsonMode: true, temperature: 0 }
        );
        const parsed = JSON.parse(extractJson(resp.content));
        const verdict = parsed.verdict ?? "uncertain";
        const key = `${ctx.finding.file}:${ctx.finding.line}:${ctx.finding.title}`;
        out.set(key, {
          findingId: ctx.finding.id,
          verdict,
          confidence: typeof parsed.confidence === "number" ? parsed.confidence : ctx.finding.confidence,
          reasoning: parsed.reasoning ?? "",
          isExploitable: parsed.isExploitable,
          suggestedSeverity: parsed.suggestedSeverity,
        });
      } catch {
        // on failure, keep original
      }
    }
    return out;
  }

  async explainFinding(finding: Finding, root: string): Promise<string | null> {
    if (!this.provider || !this.isEnabled()) return null;
    const ctx = buildBatchContexts([finding], root)[0];
    if (!ctx) return null;
    const prompt = fillTemplate(PROMPTS.explanation, {
      findingJson: JSON.stringify(finding, null, 2),
      code: ctx.surroundingCode.slice(0, 4000),
    });
    try {
      const resp = await this.provider.chat([{ role: "user", content: prompt }], { temperature: 0 });
      return resp.content;
    } catch { return null; }
  }

  async generateFix(finding: Finding, root: string): Promise<{ fix: string; explanation: string } | null> {
    if (!this.provider || !this.isEnabled()) return null;
    const ctx = buildBatchContexts([finding], root)[0];
    if (!ctx) return null;
    const prompt = fillTemplate(PROMPTS.fixGeneration, {
      findingJson: JSON.stringify(finding, null, 2),
      code: ctx.surroundingCode.slice(0, 4000),
    });
    try {
      const resp = await this.provider.chat([{ role: "user", content: prompt }], { jsonMode: true, temperature: 0 });
      const parsed = JSON.parse(extractJson(resp.content));
      if (parsed.fix) return { fix: parsed.fix, explanation: parsed.explanation ?? "" };
      return null;
    } catch { return null; }
  }
}

function extractJson(s: string): string {
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : s;
}
