import type { AIProvider, AIChatMessage, AIResponse, AIProviderOptions } from "./types.js";
import { fetchWithTimeout } from "./fetch.js";

export class OpenAIProvider implements AIProvider {
  name = "openai";
  private apiKey: string;
  private model: string;
  private baseUrl: string;
  private temperature: number;

  constructor(opts: AIProviderOptions) {
    this.apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY ?? process.env.ANTHROPIC_AUTH_TOKEN ?? "";
    this.model = opts.model ?? process.env.MODEL ?? "z-ai/glm-5.3-free";
    this.baseUrl = opts.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? "https://api.openai.com/v1";
    this.temperature = opts.temperature ?? 0;
  }

  isConfigured(): boolean {
    if (!this.apiKey) return false;
    // nvapi keys are for NVIDIA, not OpenAI — treat as not configured for this provider
    if (this.apiKey.startsWith("nvapi-")) return false;
    return true;
  }

  async chat(messages: AIChatMessage[], opts?: { temperature?: number; maxTokens?: number; jsonMode?: boolean }): Promise<AIResponse> {
    if (!this.isConfigured()) throw new Error("OpenAI API key not configured (OPENAI_API_KEY)");
    const res = await fetchWithTimeout(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: opts?.temperature ?? this.temperature,
        max_tokens: opts?.maxTokens,
        response_format: opts?.jsonMode ? { type: "json_object" } : undefined,
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`OpenAI error ${res.status}: ${txt.slice(0, 500)}`);
    }
    const data = await res.json() as any;
    return { content: data.choices?.[0]?.message?.content ?? "", usage: data.usage, raw: data };
  }
}
