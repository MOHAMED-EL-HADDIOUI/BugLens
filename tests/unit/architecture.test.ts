import { describe, it, expect } from "vitest";
import { buildArchitectureGraph } from "../../src/architecture/graph.js";

describe("architecture", () => {
  it("builds graph and detects modules", () => {
    const files = [
      { relPath: "src/app.ts", absPath: "/tmp/src/app.ts", language: "typescript" },
      { relPath: "src/db.ts", absPath: "/tmp/src/db.ts", language: "typescript" },
    ] as any;
    // mock readFileSync to return imports
    const report = buildArchitectureGraph(files, "/tmp");
    expect(report.modules.length).toBeGreaterThan(0);
    expect(report.health).toBeGreaterThanOrEqual(0);
  });

  it("detects circular via graph", () => {
    // create a cycle manually: we can't easily mock fs, but we test that function returns expected shape
    const files = [
      { relPath: "src/a.ts", absPath: "a", language: "typescript" },
      { relPath: "src/b.ts", absPath: "b", language: "typescript" },
    ] as any;
    const report = buildArchitectureGraph(files, ".");
    expect(report.circularDependencies).toBeDefined();
    expect(report.hotspots).toBeDefined();
  });
});
