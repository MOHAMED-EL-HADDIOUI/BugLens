import type { Rule } from "./types.js";
import { jsSecurityRules } from "./javascript/security.js";
import { jsBugRules } from "./javascript/bugs.js";
import { jsQualityRules } from "./javascript/quality.js";
import { jsPerformanceRules } from "./javascript/performance.js";
import { pySecurityRules } from "./python/security.js";
import { pyBugRules } from "./python/bugs.js";
import { genericSecurityRules } from "./generic/security.js";

const all: Rule[] = [
  ...jsSecurityRules,
  ...jsBugRules,
  ...jsQualityRules,
  ...jsPerformanceRules,
  ...pySecurityRules,
  ...pyBugRules,
  ...genericSecurityRules,
];

export function getRulesForLanguage(lang: string): Rule[] {
  const normalized = lang === "tsx" ? "typescript" : lang;
  // js rules apply to javascript/typescript/tsx unless explicitly limited
  return all.filter((r) => r.languages.includes(lang) || r.languages.includes(normalized) || (normalized !== lang && r.languages.includes(normalized)));
}

export function getAllRules(): Rule[] { return all; }

export function getRuleById(id: string): Rule | undefined {
  return all.find((r) => r.id === id);
}
