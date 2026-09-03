export type Lang = "javascript" | "typescript" | "tsx" | "python" | "java" | "go" | "rust" | "c" | "cpp" | "csharp" | "php" | "kotlin" | "swift" | "unknown";

const EXT_MAP: Record<string, Lang> = {
  ".js": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".jsx": "javascript",
  ".ts": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".tsx": "tsx",
  ".py": "python",
  ".pyw": "python",
  ".java": "java",
  ".go": "go",
  ".rs": "rust",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".cs": "csharp",
  ".csproj": "csharp",
  ".php": "php",
  ".kt": "kotlin",
  ".kts": "kotlin",
  ".swift": "swift",
};

export function detectLanguage(filePath: string): Lang {
  const dot = filePath.lastIndexOf(".");
  if (dot === -1) return "unknown";
  const ext = filePath.slice(dot).toLowerCase();
  return EXT_MAP[ext] ?? "unknown";
}

export function isSupported(lang: Lang): boolean {
  return lang !== "unknown";
}

export const PROJECT_MARKERS: Record<string, string> = {
  "package.json": "javascript/typescript",
  "pyproject.toml": "python",
  "requirements.txt": "python",
  "pom.xml": "java",
  "build.gradle": "java",
  "go.mod": "go",
  "Cargo.toml": "rust",
  "composer.json": "php",
  "*.csproj": "csharp",
  "Package.swift": "swift",
  "build.gradle.kts": "kotlin",
};

import { existsSync } from "node:fs";
import { join } from "node:path";

export function detectProject(root: string): string[] {
  const found: string[] = [];
  for (const [file, lang] of Object.entries(PROJECT_MARKERS)) {
    if (existsSync(join(root, file))) found.push(`${file} (${lang})`);
  }
  return found;
}
