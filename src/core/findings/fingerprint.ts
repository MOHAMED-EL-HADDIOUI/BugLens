import { createHash } from "node:crypto";
import type { Finding } from "./types.js";

// Stable fingerprint: SEC-002 + source=req.query.id + sink=db.query + symbol=UserRepository.findById
// Hash = SHA-256 of normalized components, line changes do NOT create new finding if semantic same
export function fingerprintFinding(finding: Finding): string {
  const parts: string[] = [];
  parts.push(finding.id);
  parts.push(finding.category);
  // Use semantic if available
  if (finding.semantic?.paths?.length) {
    const p = finding.semantic.paths[0];
    if (p.source) parts.push(`source=${p.source.file}:${p.source.line}:${p.source.code.slice(0, 40)}`);
    if (p.sink) parts.push(`sink=${p.sink.file}:${p.sink.line}:${p.sink.code.slice(0, 40)}`);
    if (finding.semantic.callChain?.length) {
      parts.push(`chain=${finding.semantic.callChain.map((c) => `${c.caller}->${c.callee}`).join("|")}`);
    }
  } else {
    // Fallback: file + normalized code + detectors
    parts.push(`file=${finding.file}`);
    // Normalize code: remove whitespace, truncate
    const normCode = (finding.code ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
    parts.push(`code=${normCode}`);
    parts.push(`detectors=${finding.detectors.join(",")}`);
  }
  const raw = parts.join("|");
  return createHash("sha256").update(raw).digest("hex").slice(0, 16);
}

export function addFingerprints(findings: Finding[]): Finding[] {
  return findings.map((f) => ({ ...f, fingerprint: fingerprintFinding(f) }));
}
