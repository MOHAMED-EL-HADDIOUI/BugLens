import type { ScanResult } from "../core/scanner/scan.js";
import type { Finding } from "../core/findings/types.js";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function sevColor(s: string): string {
  switch (s) {
    case "critical": return "#dc2626";
    case "high": return "#ea580c";
    case "medium": return "#ca8a04";
    case "low": return "#0891b2";
    default: return "#6b7280";
  }
}

export function toHtml(result: ScanResult): string {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 } as Record<string, number>;
  for (const f of result.findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;

  const findingsHtml = result.findings.map((f) => `
    <div class="finding severity-${f.severity}">
      <div class="finding-header">
        <span class="badge" style="background:${sevColor(f.severity)}">${esc(f.severity.toUpperCase())}</span>
        <span class="fid">${esc(f.id)}</span>
        <span class="title">${esc(f.title)}</span>
        <span class="conf">${Math.round(f.confidence * 100)}%</span>
      </div>
      <div class="file">${esc(f.file)}:${f.line}${f.column ? ":" + f.column : ""} <span class="lang">${esc(f.language ?? "")}</span></div>
      ${f.code ? `<pre class="code">${esc(f.code.slice(0, 600))}</pre>` : ""}
      <div class="desc">${esc(f.description)}</div>
      ${f.root_cause ? `<div class="meta"><b>Root cause:</b> ${esc(f.root_cause)}</div>` : ""}
      ${f.impact ? `<div class="meta"><b>Impact:</b> ${esc(f.impact)}</div>` : ""}
      <div class="meta"><b>Fix:</b> ${esc(f.recommendation)}</div>
      ${f.evidence.length ? `<div class="evidence"><b>Evidence:</b><ul>${f.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>` : ""}
      <div class="detectors">Detectors: ${esc(f.detectors.join(", "))}</div>
    </div>
  `).join("");

  const arch = result.architecture ? `
    <section class="arch">
      <h2>Architecture — Health ${result.architecture.health}/100</h2>
      <pre>${esc(result.architecture.summary)}</pre>
      ${result.architecture.circularDependencies.length ? `<div><b>Circular:</b><ul>${result.architecture.circularDependencies.map((c) => `<li>${esc(c.join(" → "))}</li>`).join("")}</ul></div>` : "<div>No circular deps ✓</div>"}
      ${result.architecture.layerViolations.length ? `<div><b>Violations:</b><ul>${result.architecture.layerViolations.map((v) => `<li>${esc(v)}</li>`).join("")}</ul></div>` : ""}
      <div><b>Modules:</b> ${esc(result.architecture.modules.join(", "))}</div>
    </section>
  ` : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>BugLens Report — ${esc(result.root)}</title>
<style>
  body{font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#0b0f14;color:#e5e7eb}
  .wrap{max-width:1000px;margin:0 auto;padding:24px}
  h1{font-size:28px;margin:0 0 8px}
  .meta{color:#9ca3af}
  .health{font-size:48px;font-weight:800}
  .grid{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:16px 0}
  .card{background:#111827;border:1px solid #1f2937;border-radius:12px;padding:12px;text-align:center}
  .card b{font-size:22px;display:block}
  .finding{background:#111827;border:1px solid #1f2937;border-left:4px solid #374151;border-radius:10px;padding:16px;margin:12px 0}
  .finding.severity-critical{border-left-color:${sevColor("critical")}}
  .finding.severity-high{border-left-color:${sevColor("high")}}
  .finding.severity-medium{border-left-color:${sevColor("medium")}}
  .badge{color:#fff;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:700;margin-right:8px}
  .fid{color:#9ca3af;font-family:monospace;margin-right:8px}
  .title{font-weight:700}
  .conf{float:right;color:#9ca3af}
  .file{color:#9ca3af;font-family:monospace;font-size:13px;margin:6px 0}
  .code{background:#0b0f14;border:1px solid #1f2937;padding:10px;border-radius:8px;overflow:auto;font-size:13px}
  .evidence ul{margin:4px 0}
  .arch{background:#111827;border:1px solid #1f2937;border-radius:10px;padding:16px;margin:20px 0}
  .arch pre{white-space:pre-wrap;color:#d1d5db}
</style>
</head>
<body>
<div class="wrap">
  <h1>BugLens</h1>
  <div class="meta">${esc(result.root)} · ${result.filesScanned} files · ${result.languages.join(", ")} · ${(result.durationMs / 1000).toFixed(2)}s${result.cacheHit ? ` · cache ${result.cacheHit}` : ""}${result.gitFiltered ? " · git filtered" : ""}</div>
  <div style="display:flex;gap:24px;align-items:center;margin:16px 0">
    <div class="health" style="color:${result.health.overall >= 80 ? "#22c55e" : result.health.overall >= 50 ? "#eab308" : "#ef4444"}">${result.health.overall}<span style="font-size:16px;color:#9ca3af">/100</span></div>
    <div>${esc(result.health.details)}<br/><span class="meta">${esc(result.health.details)}</span></div>
  </div>
  <div class="grid">
    <div class="card"><b style="color:${sevColor("critical")}">${counts.critical}</b>critical</div>
    <div class="card"><b style="color:${sevColor("high")}">${counts.high}</b>high</div>
    <div class="card"><b style="color:${sevColor("medium")}">${counts.medium}</b>medium</div>
    <div class="card"><b style="color:${sevColor("low")}">${counts.low}</b>low</div>
    <div class="card"><b>${counts.info}</b>info</div>
  </div>
  ${arch}
  <h2>Findings (${result.findings.length})</h2>
  ${result.findings.length ? findingsHtml : `<div style="padding:24px;background:#111827;border-radius:10px;text-align:center;color:#22c55e">✓ No findings — clean!</div>`}
  <div class="meta" style="margin-top:24px">Generated by BugLens 0.1.0 · ${new Date().toISOString()}</div>
</div>
</body>
</html>`;
}
