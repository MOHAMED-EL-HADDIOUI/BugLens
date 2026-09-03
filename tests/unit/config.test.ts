import { describe, it, expect } from "vitest";
import { loadConfig } from "../../src/core/config/loader.js";
import { resolve } from "node:path";

describe("config", () => {
  it("loads default when no file", () => {
    const cfg = loadConfig(resolve("tests/fixtures/clean-js"));
    expect(cfg.rules?.security).toBe(true);
    expect(cfg.severity?.minimum).toBeDefined();
  });

  it("loads project .buglens.yml", () => {
    const cfg = loadConfig(resolve("."));
    expect((cfg as any)._path).toContain(".buglens.yml");
    expect(cfg.scan?.exclude).toContain("node_modules");
  });
});
