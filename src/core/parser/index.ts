import { Parser, Language } from "web-tree-sitter";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

let initialized = false;
const langCache = new Map<string, Language>();

async function ensureInit(): Promise<void> {
  if (initialized) return;
  await Parser.init();
  initialized = true;
}

function resolveWasm(langKey: string): string | null {
  // tree-sitter-wasms out dir resolution
  const candidates: string[] = [];

  // 1) local node_modules relative to BugLens
  try {
    const req = createRequire(import.meta.url);
    const pkgPath = req.resolve("tree-sitter-wasms/package.json");
    const base = dirname(pkgPath);
    candidates.push(join(base, "out", `tree-sitter-${langKey}.wasm`));
  } catch {}

  // 2) global fallback (dev machine)
  candidates.push(`C:/Users/asus/node_modules/tree-sitter-wasms/out/tree-sitter-${langKey}.wasm`);

  // 3) next to web-tree-sitter
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

const LANG_MAP: Record<string, string> = {
  javascript: "javascript",
  typescript: "typescript",
  tsx: "tsx",
  python: "python",
  java: "java",
  go: "go",
  rust: "rust",
  c: "c",
  cpp: "cpp",
  csharp: "c_sharp",
  c_sharp: "c_sharp",
  php: "php",
  kotlin: "kotlin",
  swift: "swift",
};

export interface ParsedFile {
  language: string;
  code: string;
  tree: import("web-tree-sitter").Tree;
  parser: Parser;
}

async function loadLanguage(wasmKey: string): Promise<Language | null> {
  const cached = langCache.get(wasmKey);
  if (cached) return cached;
  const wasmPath = resolveWasm(wasmKey);
  if (!wasmPath) return null;
  try {
    const lang = await Language.load(wasmPath);
    langCache.set(wasmKey, lang);
    return lang;
  } catch {
    // WASM load may fail in some test envs (vitest without fetch) — gracefully degrade to regex-only scanning
    return null;
  }
}

export async function parseFile(absPath: string, language: string): Promise<ParsedFile | null> {
  await ensureInit();
  const wasmKey = LANG_MAP[language];
  if (!wasmKey) return null;
  const lang = await loadLanguage(wasmKey);
  if (!lang) return null;
  const code = readFileSync(absPath, "utf8");
  const parser = new Parser();
  parser.setLanguage(lang);
  const tree = parser.parse(code);
  if (!tree) return null;
  return { language, code, tree, parser };
}

export async function parseText(code: string, language: string): Promise<ParsedFile | null> {
  await ensureInit();
  const wasmKey = LANG_MAP[language];
  if (!wasmKey) return null;
  const lang = await loadLanguage(wasmKey);
  if (!lang) return null;
  const parser = new Parser();
  parser.setLanguage(lang);
  const tree = parser.parse(code);
  if (!tree) return null;
  return { language, code, tree, parser };
}
