import { OpenAICompatibleProvider } from "./openai-compatible.js";
import type { AIProviderOptions } from "./types.js";

export class DeepSeekProvider extends OpenAICompatibleProvider {
  name = "deepseek";
  constructor(opts: AIProviderOptions) {
    super({
      model: opts.model ?? "deepseek-chat",
      baseUrl: opts.baseUrl ?? "https://api.deepseek.com/v1",
      apiKey: opts.apiKey ?? process.env.DEEPSEEK_API_KEY,
      temperature: opts.temperature,
    });
  }
}
