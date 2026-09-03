export interface AIProviderOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AIChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIResponse {
  content: string;
  usage?: { promptTokens?: number; completionTokens?: number };
  raw?: unknown;
}

export interface AIProvider {
  name: string;
  chat(messages: AIChatMessage[], opts?: { temperature?: number; maxTokens?: number; jsonMode?: boolean }): Promise<AIResponse>;
  isConfigured(): boolean;
}

export interface ProviderConfig {
  provider: string; // openai | anthropic | gemini | deepseek | ollama | openai-compatible
  model?: string;
  temperature?: number;
  baseUrl?: string;
  apiKey?: string;
}
