import { existsSync, writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import chalk from "chalk";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { detectTerminal } from "../ui/terminal.js";
import { colors } from "../ui/colors.js";

const TEMPLATE = `project:
  name: my-project

scan:
  exclude:
    - node_modules
    - dist
    - build
    - .git
    - coverage
    - vendor

severity:
  minimum: low  # critical|high|medium|low|info

ai:
  enabled: false
  provider: anthropic  # openai|anthropic|gemini|deepseek|ollama|openai-compatible
  model: z-ai/glm-5.3-free
  temperature: 0
  baseUrl: https://api.tokenrouter.com  # TokenRouter
  # apiKey: \${ANTHROPIC_AUTH_TOKEN}     # or set via env

rules:
  security: true
  bugs: true
  performance: true
  architecture: true
  quality: true

fixes:
  enabled: false
  require_confirmation: true
`;

export function runInit(target?: string): void {
  const root = resolve(target ?? ".");
  const out = join(root, ".buglens.yml");
  if (existsSync(out)) {
    console.log(chalk.yellow(`.buglens.yml already exists at ${out}`));
    return;
  }
  writeFileSync(out, TEMPLATE, "utf8");
  console.log(chalk.green(`Created ${out}`));
}

export async function runInitWizard(target?: string, opts: { ci?: boolean } = {}): Promise<void> {
  const caps = detectTerminal();
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;
  const success = caps.supportsColor ? colors.success : (s: string) => s;

  console.log(bold("BugLens Configuration Wizard"));
  console.log(dim("────────────────────────"));
  console.log("");

  const root = resolve(target ?? ".");

  // Detect project
  let projectType = "Generic";
  let pkgManager = "npm";
  let testFramework = "none";

  try {
    const { detectProject } = await import("../../core/scanner/language.js");
    const markers = detectProject(root);
    if (markers.length) {
      if (markers.some((m) => m.includes("typescript"))) projectType = "TypeScript";
      else if (markers.some((m) => m.includes("javascript"))) projectType = "JavaScript";
      else if (markers.some((m) => m.includes("python"))) projectType = "Python";
      else projectType = markers[0]?.split(" ")[0] ?? "Generic";
    }
  } catch {}

  if (existsSync(join(root, "package-lock.json"))) pkgManager = "npm";
  else if (existsSync(join(root, "pnpm-lock.yaml"))) pkgManager = "pnpm";
  else if (existsSync(join(root, "yarn.lock"))) pkgManager = "yarn";
  else if (existsSync(join(root, "pyproject.toml"))) pkgManager = "pip";
  else if (existsSync(join(root, "go.mod"))) pkgManager = "go";

  try {
    const { detectTests } = await import("../../core/test-detector.js");
    const info = await detectTests(root);
    if (info.frameworks.length) testFramework = info.frameworks[0];
  } catch {}

  console.log(`${success("✓")} Project detected: ${projectType}`);
  console.log(`${success("✓")} Package manager: ${pkgManager}`);
  console.log(`${success("✓")} Test framework: ${testFramework}`);
  console.log("");

  // Choose AI mode — simple list with arrow keys via readline
  const aiOptions = ["Disabled", "OpenAI", "Anthropic", "Gemini", "DeepSeek", "Ollama", "OpenAI-compatible"];
  console.log(bold("Choose AI mode:"));
  console.log(dim("  Use arrow keys and Enter, or type number (1-7)"));
  aiOptions.forEach((opt, i) => {
    const prefix = i === 0 ? ">" : " ";
    const line = `${prefix} ${opt}`;
    console.log(i === 0 ? colors.brand(line) : dim(line));
  });
  console.log("");

  let aiChoice = "Disabled";
  if (caps.isInteractive) {
    try {
      const rl = createInterface({ input: stdin, output: stdout });
      const answer = await rl.question(dim("Select [1-7] (default 1): "));
      await rl.close();
      const idx = parseInt(answer.trim(), 10);
      if (!isNaN(idx) && idx >= 1 && idx <= aiOptions.length) {
        aiChoice = aiOptions[idx - 1];
      }
    } catch {
      aiChoice = "Disabled";
    }
  }

  console.log("");
  console.log(dim("Creating .buglens.yml..."));
  console.log("");

  let aiEnabled = false;
  let provider = "openai";
  if (aiChoice !== "Disabled") {
    aiEnabled = true;
    provider = aiChoice.toLowerCase().replace("openai-compatible", "openai-compatible");
  }

  let content = TEMPLATE.replace("enabled: false", `enabled: ${aiEnabled}`).replace("provider: openai", `provider: ${provider}`);
  if (aiChoice === "Ollama") {
    content = content.replace("# baseUrl: http://localhost:11434/v1", "baseUrl: http://localhost:11434/v1");
  }

  const out = join(root, ".buglens.yml");
  if (existsSync(out)) {
    console.log(chalk.yellow(`.buglens.yml already exists at ${out}`));
    return;
  }
  writeFileSync(out, content, "utf8");
  console.log(`${success("✓")} Configuration created`);
  console.log(dim(`  ${out}`));
  console.log("");

  if (opts.ci) {
    const workflowDir = join(root, ".github", "workflows");
    const workflowPath = join(workflowDir, "buglens.yml");
    try {
      const { mkdirSync } = await import("node:fs");
      mkdirSync(workflowDir, { recursive: true });
      const workflow = `name: BugLens
on: [push, pull_request]
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci && npm run build
      - run: node dist/cli/index.js scan . --format sarif --output results.sarif
        continue-on-error: true
      - uses: github/codeql-action/upload-sarif@v3
        with: { sarif_file: results.sarif }
`;
      if (!existsSync(workflowPath)) {
        writeFileSync(workflowPath, workflow, "utf8");
        console.log(`${success("✓")} GitHub workflow created`);
        console.log(dim(`  ${workflowPath}`));
      }
    } catch {}
  }
}
