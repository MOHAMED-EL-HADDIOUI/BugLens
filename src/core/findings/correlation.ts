import type { Finding } from "./types.js";

function keyOf(f: Finding): string {
  return `${f.file}:${f.line}:${f.title}`;
}

/** Merge duplicate findings reported by multiple detectors. */
export function correlate(findings: Finding[]): Finding[] {
  const map = new Map<string, Finding>();
  for (const f of findings) {
    const k = keyOf(f);
    const existing = map.get(k);
    if (!existing) {
      map.set(k, { ...f, evidence: [...f.evidence], detectors: [...f.detectors] });
      continue;
    }
    // independent detectors agreeing -> boost confidence slightly (cap 0.99)
    const isNewDetector = f.detectors.some((d) => !existing.detectors.includes(d));
    if (f.confidence > existing.confidence) existing.confidence = f.confidence;
    else if (isNewDetector) {
      existing.confidence = Math.min(0.99, existing.confidence + 0.03);
    }
    // combine evidence, keep max confidence, merge detectors
    existing.evidence = [...new Set([...existing.evidence, ...f.evidence])];
    existing.detectors = [...new Set([...existing.detectors, ...f.detectors])];
    // keep most severe
    const rank = { critical: 5, high: 4, medium: 3, low: 2, info: 1 } as const;
    if (rank[f.severity] > rank[existing.severity]) existing.severity = f.severity;
  }
  return [...map.values()].sort((a, b) => {
    const r = { critical: 5, high: 4, medium: 3, low: 2, info: 1 } as const;
    return r[b.severity] - r[a.severity] || b.confidence - a.confidence;
  });
}
