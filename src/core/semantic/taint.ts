export type SourceCategory = "web" | "env" | "file" | "network";
export type SinkCategory = "sql" | "shell" | "html" | "path" | "ssrf" | "deserialization" | "eval" | "redirect" | "logging" | "secret";

export interface SourceDef {
  pattern: RegExp;
  category: SourceCategory;
  languages?: string[];
  confidence: number;
}

export interface SinkDef {
  pattern: RegExp;
  category: SinkCategory;
  languages?: string[];
  confidence: number;
}

export interface SanitizerDef {
  pattern: RegExp;
  category: string;
  languages?: string[];
}

// Sources
export const SOURCES: SourceDef[] = [
  { pattern: /req\.(query|params|body|headers)\b/, category: "web", confidence: 0.95 },
  { pattern: /request\.(args|form|GET|POST|query_params)\b/, category: "web", confidence: 0.95 },
  { pattern: /ctx\.query\b/, category: "web", confidence: 0.9 },
  { pattern: /searchParams\.get\b/, category: "web", confidence: 0.9 },
  { pattern: /process\.env\b/, category: "env", confidence: 0.9 },
  { pattern: /os\.environ\b/, category: "env", confidence: 0.9 },
  { pattern: /System\.getenv\b/, category: "env", confidence: 0.9 },
  { pattern: /readFile(Sync)?\b/, category: "file", confidence: 0.8 },
  { pattern: /fetch\s*\(/, category: "network", confidence: 0.7 },
  { pattern: /axios\.(get|post)\b/, category: "network", confidence: 0.7 },
];

// Sinks
export const SINKS: SinkDef[] = [
  { pattern: /\.query\s*\(/, category: "sql", confidence: 0.95 },
  { pattern: /\.execute\s*\(/, category: "sql", confidence: 0.95 },
  { pattern: /db\.query\b/, category: "sql", confidence: 0.9 },
  { pattern: /cursor\.execute\b/, category: "sql", confidence: 0.9 },
  { pattern: /\bexec\s*\(/, category: "shell", confidence: 0.95 },
  { pattern: /spawn\s*\(/, category: "shell", confidence: 0.9 },
  { pattern: /child_process/, category: "shell", confidence: 0.85 },
  { pattern: /innerHTML\s*=/, category: "html", confidence: 0.95 },
  { pattern: /dangerouslySetInnerHTML/, category: "html", confidence: 0.95 },
  { pattern: /sendFile\s*\(/, category: "path", confidence: 0.9 },
  { pattern: /readFile\s*\(/, category: "path", confidence: 0.85 },
  { pattern: /createReadStream\s*\(/, category: "path", confidence: 0.85 },
  { pattern: /path\.join.*\(/, category: "path", confidence: 0.6 },
  { pattern: /fetch\s*\(/, category: "ssrf", confidence: 0.85 },
  { pattern: /axios\.(get|post)\s*\(/, category: "ssrf", confidence: 0.85 },
  { pattern: /http\.Client/, category: "ssrf", confidence: 0.8 },
  { pattern: /\beval\s*\(/, category: "eval", confidence: 0.95 },
  { pattern: /new Function/, category: "eval", confidence: 0.95 },
  { pattern: /console\.log\s*\(/, category: "logging", confidence: 0.7 },
  { pattern: /logger\.(info|error|debug)\s*\(/, category: "logging", confidence: 0.7 },
];

// Sanitizers
export const SANITIZERS: SanitizerDef[] = [
  { pattern: /\?\s*[,\)]/, category: "parameterized" }, // ?
  { pattern: /\$\d/, category: "parameterized" }, // $1
  { pattern: /DOMPurify\.sanitize/, category: "html_escape" },
  { pattern: /escapeHtml/, category: "html_escape" },
  { pattern: /path\.normalize/, category: "path_normalization" },
  { pattern: /path\.join.*allowlist/, category: "allowlist" },
  { pattern: /encodeURIComponent/, category: "url_escape" },
  { pattern: /shell-quote/, category: "shell_escape" },
  { pattern: /Joi\.validate/, category: "schema" },
  { pattern: /zod\.parse/, category: "schema" },
  { pattern: /validateInteger|validateString/, category: "allowlist" },
];

export function matchSource(line: string): SourceDef | null {
  for (const s of SOURCES) if (s.pattern.test(line)) return s;
  return null;
}
export function matchSink(line: string): SinkDef | null {
  for (const s of SINKS) if (s.pattern.test(line)) return s;
  return null;
}
export function matchSanitizer(line: string): SanitizerDef | null {
  for (const s of SANITIZERS) if (s.pattern.test(line)) return s;
  return null;
}
