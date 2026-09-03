import type { Finding } from "../findings/types.js";
import type { ParsedFile } from "../parser/index.js";

export interface RuleContext {
  relPath: string;
  absPath: string;
  language: string;
  parsed: ParsedFile | null; // may be null if parse failed or binary
  code: string;
}

export interface Rule {
  id: string;          // e.g. SEC-001
  title: string;
  category: Finding["category"];
  severity: Finding["severity"];
  confidence: number;
  languages: string[]; // ["javascript","typescript","tsx"] etc
  description: string;
  check(ctx: RuleContext): Finding[] | Promise<Finding[]>;
}
