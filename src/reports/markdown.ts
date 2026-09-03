import type { ScanResult } from "../core/scanner/scan.js";

export function toMarkdown(result: ScanResult): string {
  const lines: string[] = [];
  lines.push(`# BugLens Report`);
  lines.push(``);
  lines.push(`- **Repository:** \`${result.root}\``);
  lines.push(`- **Files scanned:** ${result.filesScanned} · **Languages:** ${result.languages.join(", ")} · **Duration:** ${(result.durationMs / 1000).toFixed(2)}s`);
  lines.push(`- **Health:** ${result.health.overall}/100 — ${result.health.details}`);
  if (result.cacheHit) lines.push(`- **Cache hits:** ${result.cacheHit}`);
  if (result.gitFiltered) lines.push(`- **Git filtered**`);
  lines.push(``);
  if (result.architecture) {
    lines.push(`## Architecture — ${result.architecture.health}/100`);
    lines.push("```");
    lines.push(result.architecture.summary);
    lines.push("```");
    if (result.architecture.circularDependencies.length) {
      lines.push(`**Circular dependencies:**`);
      for (const c of result.architecture.circularDependencies) lines.push(`- ${c.join(" → ")}`);
    }
    lines.push("");
  }
  lines.push(`## Findings (${result.findings.length})`);
  lines.push(``);
  if (result.findings.length === 0) {
    lines.push(`✓ No findings — clean!`);
  } else {
    const bySev = { critical: 0, high: 0, medium: 0, low: 0, info: 0 } as Record<string, number>;
    for (const f of result.findings) bySev[f.severity]++;
    lines.push(`| Severity | Count |`);
    lines.push(`|---|---|`);
    for (const s of ["critical", "high", "medium", "low", "info"]) lines.push(`| ${s} | ${bySev[s]} |`);
    lines.push(``);
    for (const f of result.findings) {
      lines.push(`### [${f.id}] ${f.title} — ${f.severity.toUpperCase()} (${Math.round(f.confidence * 100)}%)`);
      lines.push(`- **File:** \`${f.file}:${f.line}\` · \`${f.language}\``);
      if (f.code) lines.push(`- **Code:** \`${f.code.slice(0, 120)}\``);
      lines.push(`- **Description:** ${f.description}`);
      if (f.impact) lines.push(`- **Impact:** ${f.impact}`);
      lines.push(`- **Fix:** ${f.recommendation}`);
      if (f.evidence.length) lines.push(`- **Evidence:** ${f.evidence.join("; ")}`);
      lines.push(``);
    }
  }
  return lines.join("\n");
}
