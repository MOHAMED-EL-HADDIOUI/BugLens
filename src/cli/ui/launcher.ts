import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";
import { showMenu } from "./menu.js";
import { scanProject } from "../../core/scanner/scan.js";
import { loadHistory } from "./history.js";

export async function runLauncher(): Promise<void> {
  const caps = detectTerminal();
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;

  const options = [
    { label: "Scan project", value: "scan", hint: "buglens scan ." },
    { label: "Deep scan", value: "deep", hint: "buglens scan . --deep" },
    { label: "Scan Git changes", value: "git", hint: "buglens scan --changed" },
    { label: "Generate fixes", value: "fix", hint: "buglens fix . --dry-run" },
    { label: "Explain a finding", value: "explain", hint: "buglens explain <file>:<line>" },
    { label: "Generate report", value: "report", hint: "buglens report . --format html" },
    { label: "Doctor", value: "doctor", hint: "Diagnose installation" },
    { label: "Exit", value: "exit", hint: "" },
  ];

  const choice = await showMenu("What would you like to do?", options, caps);
  if (!choice || choice === "exit") {
    console.log(dim("Goodbye."));
    return;
  }

  switch (choice) {
    case "scan": {
      const { runScan } = await import("../commands/scan.js");
      await runScan(".", {});
      break;
    }
    case "deep": {
      console.log(bold("Deep Analysis"));
      console.log("");
      console.log("This enables:");
      console.log(`${colors.success("✓")} Expanded analysis`);
      console.log(`${colors.success("✓")} Architecture inspection`);
      console.log(`${colors.success("✓")} AI verification`);
      console.log(`${colors.success("✓")} Extended rule evaluation`);
      console.log("");
      const { showMenu: showConfirm } = await import("./menu.js");
      const confirm = await showConfirm("Continue with deep scan?", [
        { label: "Yes, start deep scan", value: "yes" },
        { label: "Cancel", value: "no" },
      ]);
      if (confirm === "yes") {
        const { runScan } = await import("../commands/scan.js");
        await runScan(".", { deep: true });
      }
      break;
    }
    case "git": {
      const isGit = existsSync(join(process.cwd(), ".git"));
      if (!isGit) {
        console.log(colors.danger("✗ Current directory is not a Git repository."));
        return;
      }
      const { getChangedFiles } = await import("../../git/changed.js");
      const changed = getChangedFiles({ root: process.cwd(), changed: true }) ?? [];
      const staged = getChangedFiles({ root: process.cwd(), staged: true }) ?? [];
      console.log(bold("Git repository detected"));
      console.log("");
      console.log(`Changes:`);
      console.log(`  ${changed.length} modified`);
      console.log(`  ${staged.length} staged`);
      const untracked = getChangedFiles({ root: process.cwd(), changed: true })?.filter((f) => !changed.includes(f)) ?? [];
      console.log(`  ${untracked.length} untracked`);
      console.log("");
      const confirm = await showMenu("Start changed-file analysis?", [
        { label: "Yes", value: "yes" },
        { label: "No", value: "no" },
      ]);
      if (confirm === "yes") {
        const { runScan } = await import("../commands/scan.js");
        await runScan(".", { changed: true });
      }
      break;
    }
    case "fix": {
      const { showMenu: m } = await import("./menu.js");
      const mode = await m("AI Fix Engine\n\nBugLens will:\n  1. Analyze findings\n  2. Generate patches\n  3. Validate syntax\n  4. Run related tests\n  5. Re-scan for regressions\n\nMode:", [
        { label: "Preview only", value: "preview" },
        { label: "Apply safe fixes", value: "apply" },
        { label: "Cancel", value: "cancel" },
      ]);
      if (mode === "preview") {
        const { runFix } = await import("../commands/fix.js");
        await runFix(".", { dryRun: true });
      } else if (mode === "apply") {
        const { runFix } = await import("../commands/fix.js");
        await runFix(".", { yes: true });
      }
      break;
    }
    case "explain": {
      const { createInterface } = await import("node:readline/promises");
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const target = await rl.question("Enter file:line (e.g. src/auth.ts:42): ");
      await rl.close();
      if (target.trim()) {
        const { runExplain } = await import("../commands/explain.js");
        await runExplain(target.trim(), {});
      }
      break;
    }
    case "report": {
      const choice = await showMenu("Generate report", [
        { label: "HTML", value: "html" },
        { label: "JSON", value: "json" },
        { label: "SARIF", value: "sarif" },
        { label: "Markdown", value: "markdown" },
      ]);
      if (choice) {
        const { runScan } = await import("../commands/scan.js");
        await runScan(".", { format: choice, output: `buglens-report.${choice}` });
      }
      break;
    }
    case "doctor": {
      const { runDoctor } = await import("../commands/doctor.js");
      await runDoctor();
      break;
    }
  }
}
