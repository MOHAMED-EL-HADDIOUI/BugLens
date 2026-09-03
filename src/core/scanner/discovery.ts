import fg from "fast-glob";
import { readFileSync, existsSync } from "node:fs";
import { resolve, relative, join } from "node:path";
import ignore from "ignore";
import { detectLanguage, type Lang } from "./language.js";

export interface DiscoveredFile {
  absPath: string;
  relPath: string;
  language: Lang;
}

export interface DiscoveryOptions {
  root: string;
  include?: string[];
  exclude?: string[];
  useGitignore?: boolean;
}

const DEFAULT_EXCLUDE = [
  "node_modules/**",
  "dist/**",
  "build/**",
  ".git/**",
  "coverage/**",
  ".next/**",
  ".nuxt/**",
  "vendor/**",
  ".buglens/**",
  "**/*.min.js",
  "**/*.map",
  "package-lock.json",
];

const SUPPORTED_GLOBS = ["**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx,py,pyw,java,go,rs,c,h,cpp,cc,cxx,hpp,cs,php,kt,kts,swift}"];

function loadGitignore(root: string): string[] {
  const p = join(root, ".gitignore");
  if (!existsSync(p)) return [];
  try {
    return readFileSync(p, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
  } catch { return []; }
}

export async function discoverFiles(opts: DiscoveryOptions): Promise<DiscoveredFile[]> {
  const root = resolve(opts.root);
  const ig = ignore();
  const excludes = [...DEFAULT_EXCLUDE, ...(opts.exclude ?? [])];
  // also respect .gitignore
  if (opts.useGitignore !== false) {
    ig.add(loadGitignore(root));
  }
  ig.add(excludes);

  const patterns = opts.include?.length ? opts.include : SUPPORTED_GLOBS;

  const entries = await fg(patterns, {
    cwd: root,
    absolute: true,
    dot: false,
    onlyFiles: true,
    followSymbolicLinks: false,
    suppressErrors: true,
  });

  const out: DiscoveredFile[] = [];
  for (const abs of entries) {
    const rel = relative(root, abs).replace(/\\/g, "/");
    if (ig.ignores(rel)) continue;
    const lang = detectLanguage(abs);
    if (lang === "unknown") continue;
    // extra exclude check via ignore (handles directory patterns)
    if (excludes.some((pat) => ig.ignores(rel))) continue;
    out.push({ absPath: abs, relPath: rel, language: lang });
  }
  return out.sort((a, b) => a.relPath.localeCompare(b.relPath));
}
