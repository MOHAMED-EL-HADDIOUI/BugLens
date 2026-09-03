import { describe, it, expect } from "vitest";
import { correlate } from "../../src/core/findings/correlation.js";
import type { Finding } from "../../src/core/findings/types.js";

function mk(over: Partial<Finding> & { id: string; title: string }): Finding {
  return {
    category: "security",
    severity: "high",
    confidence: 0.9,
    file: "a.ts",
    line: 1,
    description: "d",
    recommendation: "r",
    evidence: ["e1"],
    detectors: ["D1"],
    ...over,
  } as Finding;
}

describe("correlation", () => {
  it("deduplicates same file:line:title", () => {
    const f1 = mk({ id: "SEC-001", title: "Hardcoded", file: "app.js", line: 10, evidence: ["a"], detectors: ["SEC-001"] });
    const f2 = mk({ id: "SEC-001", title: "Hardcoded", file: "app.js", line: 10, evidence: ["b"], detectors: ["SEC-001"] });
    const out = correlate([f1, f2]);
    expect(out).toHaveLength(1);
    expect(out[0].evidence).toEqual(expect.arrayContaining(["a", "b"]));
  });

  it("keeps distinct lines separate", () => {
    const f1 = mk({ id: "SEC-001", title: "Hardcoded", line: 10 });
    const f2 = mk({ id: "SEC-001", title: "Hardcoded", line: 11 });
    expect(correlate([f1, f2])).toHaveLength(2);
  });

  it("boosts confidence when second detector agrees", () => {
    const f1 = mk({ id: "SEC-001", title: "X", line: 5, confidence: 0.8, detectors: ["A"] });
    const f2 = mk({ id: "SEC-001", title: "X", line: 5, confidence: 0.8, detectors: ["B"] });
    const out = correlate([f1, f2]);
    expect(out[0].confidence).toBeGreaterThan(0.8);
  });
});
