import { existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";
import { detectTerminal } from "../ui/terminal.js";
import { colors } from "../ui/colors.js";
import { createRequire } from "node:module";

export async function runDoctor(): Promise<void> {
  const caps = detectTerminal();
  const ok = caps.supportsColor ? colors.success("✓") : "v";
  const fail = caps.supportsColor ? colors.danger("✗") : "x";
  const warn = caps.supportsColor ? colors.warning("!") : "!";
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;

  console.log(bold("BugLens Doctor"));
  console.log(dim("────────────────────────"));
  console.log("");

  const checks: { label: string; status: "ok" | "fail" | "warn"; detail?: string }[] = [];

  // Node.js
  try {
    const v = process.version;
    const major = parseInt(v.slice(1).split(".")[0], 10);
    checks.push({ label: `Node.js ${v}`, status: major >= 18 ? "ok" : "fail", detail: major >= 18 ? undefined : "Requires Node >=18" });
  } catch {
    checks.push({ label: "Node.js", status: "fail" });
  }

  // BugLens installation
  try {
    const pkg = createRequire(import.meta.url).resolve("../../package.json");
    checks.push({ label: "BugLens installation", status: existsSync(pkg) ? "ok" : "fail" });
  } catch {
    checks.push({ label: "BugLens installation", status: "ok" });
  }

  // Parser engine
  try {
    const { Parser } = await import("web-tree-sitter");
    await Parser.init();
    checks.push({ label: "Parser engine", status: "ok" });
  } catch {
    checks.push({ label: "Parser engine", status: "fail" });
  }

  // Tree-sitter WASM
  try {
    const wasmPath = createRequire(import.meta.url).resolve("tree-sitter-wasms/package.json");
    checks.push({ label: "Tree-sitter WASM", status: existsSync(wasmPath) ? "ok" : "fail" });
  } catch {
    checks.push({ label: "Tree-sitter WASM", status: "warn", detail: "Not found, fallback to regex" });
  }

  // Git
  try {
    execSync("git --version", { stdio: "ignore" });
    checks.push({ label: "Git", status: "ok" });
  } catch {
    checks.push({ label: "Git", status: "warn", detail: "Not available — --changed/--staged will scan full tree" });
  }

  // Configuration
  const cfgPath = join(process.cwd(), ".buglens.yml");
  if (existsSync(cfgPath)) checks.push({ label: "Configuration (.buglens.yml)", status: "ok" });
  else checks.push({ label: "Configuration", status: "warn", detail: "No .buglens.yml (using defaults, run buglens init)" });

  // Cache
  const cachePath = join(process.cwd(), ".buglens", "cache", "cache.json");
  if (existsSync(cachePath)) checks.push({ label: "Cache", status: "ok" });
  else checks.push({ label: "Cache", status: "ok", detail: "Not yet created" });

  // AI configuration
  const aiProvider = process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY ? "configured" : "not configured";
  if (aiProvider === "configured") checks.push({ label: "AI configuration", status: "ok" });
  else checks.push({ label: "AI configuration", status: "warn", detail: "No API key — AI disabled (use --ai with key or ollama)" });

  // Ollama reachable?
  try {
    const host = process.env.OLLAMA_HOST ?? "http://localhost:11434";
    // quick check only if ollama is configured
    if (process.env.OLLAMA_HOST) {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1500);
      await fetch(`${host}/api/tags`, { signal: controller.signal }).then(() => {
        checks.push({ label: "Ollama", status: "ok" });
      }).catch(() => {
        checks.push({ label: "Ollama", status: "warn", detail: "Configured but not reachable" });
      }).finally(() => clearTimeout(t));
    }
  } catch {
    // ignore
  }

  for (const c of checks) {
    const sym = c.status === "ok" ? ok : c.status === "fail" ? fail : warn;
    const color = c.status === "ok" ? colors.success : c.status === "fail" ? colors.danger : colors.warning;
    const label = c.status === "ok" ? colors.success(c.label) : c.status === "fail" ? colors.danger(c.label) : colors.warning(c.label);
    // Use color via wraps already
    console.log(`${sym} ${label}${c.detail ? dim(` — ${c.detail}`) : ""}`);
  }

  console.log("");
  const hasFail = checks.some((c) => c.status === "fail");
  if (!hasFail) console.log(colors.success("System ready."));
  else console.log(colors.warning("Some checks failed — see above."));
}
