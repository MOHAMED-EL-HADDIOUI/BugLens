export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Category = "security" | "bug" | "quality" | "performance" | "architecture" | "reliability";
export type Confidence = number; // 0..1

export type DataFlowNode = {
  file: string;
  line: number;
  code: string;
  kind: "source" | "propagation" | "sanitizer" | "sink";
  category?: string;
  confidence: number;
  variable?: string;
};

export type CallChainNode = {
  caller: string;
  callee: string;
  file: string;
  line: number;
  confidence: number;
};

export type SemanticEvidence = {
  sources?: DataFlowNode[];
  sinks?: DataFlowNode[];
  paths?: { source: DataFlowNode; sink: DataFlowNode; intermediates: DataFlowNode[]; sanitizers: DataFlowNode[]; length: number; confidence: number }[];
  sanitizers?: DataFlowNode[];
  callChain?: CallChainNode[];
};

export interface Finding {
  id: string;
  category: Category;
  severity: Severity;
  confidence: Confidence;
  title: string;
  file: string;
  line: number;
  column?: number;
  endLine?: number;
  code?: string;
  description: string;
  root_cause?: string;
  impact?: string;
  evidence: string[];
  recommendation: string;
  fix?: string;
  references?: string[];
  detectors: string[];
  language?: string;
  semantic?: SemanticEvidence;
  fingerprint?: string;
}

export const SEVERITY_RANK: Record<Severity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

export function severityGte(a: Severity, min: Severity): boolean {
  return SEVERITY_RANK[a] >= SEVERITY_RANK[min];
}

export function validateFinding(f: unknown): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (typeof f !== "object" || f === null) return { ok: false, errors: ["not an object"] };
  const o = f as Record<string, unknown>;
  const req = ["id", "category", "severity", "confidence", "title", "file", "line", "description", "recommendation", "detectors"];
  for (const k of req) if (!(k in o)) errors.push(`missing ${k}`);
  if (typeof o.confidence === "number" && (o.confidence < 0 || o.confidence > 1)) errors.push("confidence out of range");
  return { ok: errors.length === 0, errors };
}
