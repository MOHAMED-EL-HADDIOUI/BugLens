import { describe, it, expect } from "vitest";
import { redactSecrets, shouldBlockFile } from "../../src/ai/context/redactor.js";
import { createProvider } from "../../src/ai/providers/index.js";

describe("ai redactor", () => {
  it("redacts secrets", () => {
    const { redacted, count } = redactSecrets(`apiKey = "sk_live_51HxAb2K9f3_1234567890abcdef"`);
    expect(count).toBeGreaterThan(0);
    expect(redacted).toContain("[REDACTED_SECRET]");
  });
  it("blocks .env files", () => {
    expect(shouldBlockFile(".env")).toBe(true);
    expect(shouldBlockFile("src/app.ts")).toBe(false);
  });
});

describe("ai providers", () => {
  it("creates openai provider", () => {
    const p = createProvider({ provider: "openai", model: "gpt-4o-mini", apiKey: "" });
    expect(p.name).toBe("openai");
    // isConfigured depends on env; with empty apiKey it may be false unless env has key
    expect(typeof p.isConfigured()).toBe("boolean");
  });
  it("creates ollama provider always configured", () => {
    const p = createProvider({ provider: "ollama" });
    expect(p.isConfigured()).toBe(true);
  });
});
