import type { AIProvider, AIChatMessage, AIResponse, AIProviderOptions } from "./types.js";
import { fetchWithTimeout } from "./fetch.js";

export class AnthropicProvider implements AIProvider {
  name = "anthropic";
  private apiKey: string;
  private model: string;
  private baseUrl: string;
  constructor(opts: AIProviderOptions) {
    this.apiKey = opts.apiKey ?? process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.ANTHROPIC_API_KEY ?? "";
    this.model = opts.model ?? process.env.MODEL ?? process.env.ANTHROPIC_DEFAULT_SONNET_MODEL ?? "z-ai/glm-5.3-free";
    this.baseUrl = opts.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? "https://api.anthropic.com/v1";
  }
  isConfigured(): boolean { return !!this.apiKey; }
  async chat(messages: AIChatMessage[], opts?: { maxTokens?: number; temperature?: number }): Promise<AIResponse> {
    if (!this.isConfigured()) throw new Error("Anthropic API key not configured");
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const userMsgs = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role, content: m.content }));
    const res = await fetchWithTimeout(`${this.baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        system: system || undefined,
        messages: userMsgs,
        max_tokens: opts?.maxTokens ?? 1024,
        temperature: opts?.temperature ?? 0,
      }),
    });
    if (!res.ok) throw new Error(`Anthropic error ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const data = await res.json() as any;
    const content = data.content?.[0]?.text ?? "";
    return { content, raw: data };
  }
}
