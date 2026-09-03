import type { Finding } from "../findings/types.js";

export interface HealthScore {
  overall: number;
  security: number;
  reliability: number;
  maintainability: number;
  performance: number;
  breakdown: Record<string, number>;
  details: string;
}

const weights = {
  critical: 25,
  high: 10,
  medium: 3,
  low: 1,
  info: 0,
};

export function computeHealth(findings: Finding[], filesScanned: number, testCount?: number): HealthScore {
  const byCategory: Record<string, Finding[]> = {};
  for (const f of findings) {
    byCategory[f.category] = byCategory[f.category] ?? [];
    byCategory[f.category].push(f);
  }

  function categoryScore(cats: string[], penaltyCap = 60): number {
    let penalty = 0;
    for (const c of cats) {
      for (const f of byCategory[c] ?? []) {
        penalty += weights[f.severity] * (0.5 + f.confidence * 0.5);
      }
    }
    // normalize: penalty scaled by filesScanned to avoid huge repos always bad
    const norm = filesScanned > 0 ? penalty / Math.max(1, Math.log10(filesScanned + 1) * 4) : penalty;
    return Math.max(0, Math.min(100, Math.round(100 - Math.min(penaltyCap, norm * 8))));
  }

  let security = categoryScore(["security"], 80);
  let reliability = categoryScore(["bug", "reliability"], 70);
  let maintainability = categoryScore(["quality", "architecture"], 60);
  const performance = categoryScore(["performance"], 60);

  // test coverage factor: if no tests, reduce maintainability/reliability slightly
  if (testCount === 0) {
    maintainability = Math.max(0, maintainability - 10);
    reliability = Math.max(0, reliability - 5);
  } else if (testCount !== undefined && testCount > 0 && filesScanned > 0) {
    const coverageBoost = Math.min(5, Math.floor(testCount / Math.max(1, filesScanned / 10)));
    maintainability = Math.min(100, maintainability + coverageBoost);
  }

  const overall = Math.round(security * 0.35 + reliability * 0.30 + maintainability * 0.25 + performance * 0.10);

  return {
    overall,
    security,
    reliability,
    maintainability,
    performance,
    breakdown: { security, reliability, maintainability, performance },
    details: `Security ${security} · Reliability ${reliability} · Maintainability ${maintainability} · Performance ${performance}`,
  };
}
