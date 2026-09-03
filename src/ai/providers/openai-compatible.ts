import type { AIProvider, AIChatMessage, AIResponse, AIProviderOptions } from "./types.js";
import { fetchWithTimeout } from "./fetch.js";

export class OpenAICompatibleProvider implements AIProvider {
  name = "openai-compatible";
  private apiKey: string;
  private model: string;
  private baseUrl: string;
  constructor(opts: AIProviderOptions) {
    this.apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY ?? "sk-placeholder";
    this.model = opts.model ?? "gpt-3.5-turbo";
    this.baseUrl = opts.baseUrl ?? "http://localhost:1234/v1";
  }
  isConfigured(): boolean { return !!this.baseUrl; }
  async chat(messages: AIChatMessage[], opts?: { temperature?: number; jsonMode?: boolean }): Promise<AIResponse> {
    const res = await fetchWithTimeout(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        messages,
        temperature: opts?.temperature ?? 0,
        response_format: opts?.jsonMode ? { type: "json_object" } : undefined,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI-compatible error ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const data = await res.json() as any;
    return { content: data.choices?.[0]?.message?.content ?? "", raw: data };
  }
}
