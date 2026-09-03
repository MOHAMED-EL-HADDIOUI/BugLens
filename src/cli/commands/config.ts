import { resolve } from "node:path";
import chalk from "chalk";
import { loadConfig } from "../../core/config/loader.js";

export function runConfig(target?: string, opts: { config?: string } = {}): void {
  const root = resolve(target ?? ".");
  const cfg = loadConfig(root, opts.config);
  console.log(chalk.bold("BugLens config"));
  console.log(chalk.dim(`Root: ${root}`));
  if ((cfg as any)._path) console.log(chalk.dim(`File: ${(cfg as any)._path}`));
  else console.log(chalk.yellow("No config file found — using defaults"));
  console.log(JSON.stringify(cfg, null, 2));
}
