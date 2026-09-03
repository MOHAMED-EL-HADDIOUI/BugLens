import type { AIProvider, AIChatMessage, AIResponse, AIProviderOptions } from "./types.js";
import { fetchWithTimeout } from "./fetch.js";

export class GeminiProvider implements AIProvider {
  name = "gemini";
  private apiKey: string;
  private model: string;
  constructor(opts: AIProviderOptions) {
    this.apiKey = opts.apiKey ?? process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY ?? "";
    this.model = opts.model ?? "gemini-1.5-flash";
  }
  isConfigured(): boolean { return !!this.apiKey; }
  async chat(messages: AIChatMessage[]): Promise<AIResponse> {
    if (!this.isConfigured()) throw new Error("Gemini API key not configured");
    const prompt = messages.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join("\n\n");
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;
    const res = await fetchWithTimeout(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
    if (!res.ok) throw new Error(`Gemini error ${res.status}: ${(await res.text()).slice(0, 500)}`);
    const data = await res.json() as any;
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    return { content, raw: data };
  }
}
