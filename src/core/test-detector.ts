import { existsSync, readdirSync } from "node:fs";
import { join, basename, relative } from "node:path";
import fg from "fast-glob";

export interface TestInfo {
  frameworks: string[];
  testFiles: string[];
  count: number;
}

export async function detectTests(root: string): Promise<TestInfo> {
  const frameworks: string[] = [];
  const testFiles: string[] = [];

  // markers for frameworks
  const markers: Record<string, string> = {
    "jest.config.js": "Jest",
    "jest.config.ts": "Jest",
    "jest.config.cjs": "Jest",
    "vitest.config.ts": "Vitest",
    "vitest.config.js": "Vitest",
    "pytest.ini": "Pytest",
    "pyproject.toml": "Pytest", // if contains pytest
    "go.mod": "Go test",
    "Cargo.toml": "Cargo test",
    "pom.xml": "JUnit",
    "build.gradle": "JUnit",
  };

  for (const [file, fw] of Object.entries(markers)) {
    if (existsSync(join(root, file))) {
      if (!frameworks.includes(fw)) frameworks.push(fw);
    }
  }

  // also check package.json for jest/vitest
  const pkgPath = join(root, "package.json");
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(await import("node:fs").then((m) => m.readFileSync(pkgPath, "utf8")));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps.jest) frameworks.push("Jest");
      if (deps.vitest) frameworks.push("Vitest");
      if (deps.jest || deps.vitest) {
        // ensure not duplicate
      }
    } catch {}
  }

  // find test files via glob
  const patterns = [
    "**/*.test.{js,ts,jsx,tsx}",
    "**/*.spec.{js,ts,jsx,tsx}",
    "**/__tests__/**",
    "**/test_*.py",
    "**/*_test.py",
    "**/*_test.go",
    "**/Test*.java",
    "**/*Test.java",
  ];

  try {
    const found = await fg(patterns, { cwd: root, onlyFiles: true, suppressErrors: true, dot: false });
    for (const f of found) {
      // filter out node_modules etc already via discovery but we do simple
      if (f.includes("node_modules") || f.includes("dist/") || f.includes(".git/")) continue;
      testFiles.push(f);
    }
  } catch {}

  // also check for typical test dirs
  const testDirs = ["tests", "__tests__", "test", "spec"];
  for (const d of testDirs) {
    if (existsSync(join(root, d))) {
      if (!frameworks.includes("Generic")) frameworks.push("Generic");
    }
  }

  return { frameworks: [...new Set(frameworks)], testFiles, count: testFiles.length };
}

export function findRelatedTests(targetFile: string, testFiles: string[]): string[] {
  const base = basename(targetFile).replace(/\.[^.]+$/, "");
  const lowerBase = base.toLowerCase();
  return testFiles.filter((t) => {
    const tb = basename(t).toLowerCase();
    return tb.includes(lowerBase) || t.toLowerCase().includes(lowerBase);
  }).slice(0, 5);
}
