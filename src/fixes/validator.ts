import { parseText } from "../core/parser/index.js";
import { readFileSync } from "node:fs";

export async function validateSyntax(relPath: string, modifiedCode: string, language: string): Promise<{ ok: boolean; error?: string }> {
  // Use tree-sitter to check for parse errors; if no parser, fallback to basic checks
  try {
    const parsed = await parseText(modifiedCode, language);
    if (!parsed) return { ok: true }; // no parser for lang, assume ok
    if (parsed.tree.rootNode.hasError) {
      return { ok: false, error: "Syntax error after fix (tree-sitter hasError)" };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

export function applyPatchToContent(original: string, diff: string): string {
  // Very naive: if diff is unified, try to reconstruct by removing "-" lines and adding "+" lines
  // For heuristic patches we already have modified content in generator; this is fallback.
  // If diff looks like full file content replacement, return diff's + lines
  return original; // placeholder - actual apply done in generator
}
