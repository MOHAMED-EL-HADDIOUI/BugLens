import type { AIProvider, AIChatMessage, AIResponse, AIProviderOptions } from "./types.js";
import { fetchWithTimeout } from "./fetch.js";

export class OllamaProvider implements AIProvider {
  name = "ollama";
  private model: string;
  private baseUrl: string;
  constructor(opts: AIProviderOptions) {
    this.model = opts.model ?? "llama3";
    this.baseUrl = opts.baseUrl ?? process.env.OLLAMA_HOST ?? "http://localhost:11434";
  }
  isConfigured(): boolean { return true; } // local, no key required
  async chat(messages: AIChatMessage[], opts?: { temperature?: number }): Promise<AIResponse> {
    const res = await fetchWithTimeout(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        stream: false,
        options: { temperature: opts?.temperature ?? 0 },
      }),
    });
    if (!res.ok) throw new Error(`Ollama error ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const data = await res.json() as any;
    return { content: data.message?.content ?? "", raw: data };
  }
}
