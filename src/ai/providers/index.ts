import type { ProviderConfig, AIProvider } from "./types.js";
import { OpenAIProvider } from "./openai.js";
import { AnthropicProvider } from "./anthropic.js";
import { GeminiProvider } from "./gemini.js";
import { OllamaProvider } from "./ollama.js";
import { OpenAICompatibleProvider } from "./openai-compatible.js";
import { DeepSeekProvider } from "./deepseek.js";

export function createProvider(cfg: ProviderConfig): AIProvider {
  const p = (cfg.provider ?? "openai").toLowerCase();
  const opts = { apiKey: cfg.apiKey, model: cfg.model, baseUrl: cfg.baseUrl, temperature: cfg.temperature };
  switch (p) {
    case "openai": return new OpenAIProvider(opts);
    case "anthropic": return new AnthropicProvider(opts);
    case "gemini": return new GeminiProvider(opts);
    case "ollama": return new OllamaProvider(opts);
    case "deepseek": return new DeepSeekProvider(opts);
    case "openai-compatible":
    case "compatible":
    case "local": return new OpenAICompatibleProvider(opts);
    default: return new OpenAIProvider(opts);
  }
}

export type { AIProvider, ProviderConfig } from "./types.js";
