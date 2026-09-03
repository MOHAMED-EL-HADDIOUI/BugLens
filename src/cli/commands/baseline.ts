import { resolve } from "node:path";
import chalk from "chalk";
import { scanProject } from "../../core/scanner/scan.js";
import { loadBaseline, saveBaseline, clearBaseline, baselineSummary, diffBaseline } from "../../core/baseline.js";
import { detectTerminal } from "../ui/terminal.js";
import { colors } from "../ui/colors.js";

export async function runBaseline(action: string, target?: string): Promise<void> {
  const caps = detectTerminal();
  const root = resolve(target ?? ".");
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;

  switch (action) {
    case "create": {
      console.log(bold("Creating baseline..."));
      const result = await scanProject({ path: root, useCache: false });
      const baseline = saveBaseline(root, result.findings);
      console.log(colors.success(`✓ Baseline created with ${baseline.findings.length} findings`));
      console.log(dim(`  ${root}/.buglens/baseline.json`));
      console.log(baselineSummary(baseline));
      break;
    }
    case "show": {
      const baseline = loadBaseline(root);
      if (!baseline) {
        console.log(colors.warning("No baseline found. Run buglens baseline create"));
        process.exit(1);
      }
      console.log(bold("BugLens Baseline"));
      console.log(dim("─".repeat(48)));
      console.log("");
      console.log(baselineSummary(baseline));
      console.log("");
      console.log(dim(`Created: ${new Date(baseline.created).toLocaleString()}`));
      break;
    }
    case "update": {
      console.log(bold("Updating baseline..."));
      const result = await scanProject({ path: root, useCache: false });
      const baseline = saveBaseline(root, result.findings);
      console.log(colors.success(`✓ Baseline updated to ${baseline.findings.length} findings`));
      break;
    }
    case "clear": {
      const ok = clearBaseline(root);
      if (ok) console.log(colors.success("✓ Baseline cleared"));
      else console.log(dim("No baseline to clear"));
      break;
    }
    default: {
      console.log(bold("BugLens Baseline"));
      console.log(dim("─".repeat(48)));
      console.log("");
      console.log("Existing findings: use scan --fail-on-new to gate regressions");
      const baseline = loadBaseline(root);
      if (baseline) {
        console.log(baselineSummary(baseline));
        const result = await scanProject({ path: root, useCache: false });
        const diff = diffBaseline(baseline, result.findings);
        console.log("");
        console.log(bold("Current vs Baseline:"));
        console.log(`  Existing:  ${diff.existing}`);
        console.log(`  New:       ${colors.warning(String(diff.newFindings.length))}`);
        console.log(`  Resolved:  ${colors.success(String(diff.resolved.length))}`);
        console.log(`  Unchanged: ${diff.unchanged}`);
      } else {
        console.log(dim("No baseline. Run buglens baseline create"));
      }
    }
  }
}
