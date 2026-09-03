import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";
import type { Finding } from "../../core/findings/types.js";

export async function runFindingsExplorer(findings: Finding[], scanRoot: string): Promise<void> {
  const caps = detectTerminal();
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;

  if (!findings.length) {
    console.log(colors.success("✓ No findings — clean!"));
    return;
  }

  // Non-interactive fallback: list
  if (!caps.isInteractive || caps.isCI) {
    console.log(bold("BugLens Findings"));
    console.log(dim("─".repeat(48)));
    findings.forEach((f, i) => {
      console.log(`${String(i + 1).padStart(2)}  ${f.severity.toUpperCase().padEnd(9)} ${f.id}  ${f.title}`);
      console.log(`    ${f.file}:${f.line}`);
    });
    return;
  }

  // Interactive menu
  const rl = createInterface({ input: stdin, output: stdout });
  let idx = 0;
  const pageSize = Math.min(findings.length, 15);

  const renderList = () => {
    console.clear();
    console.log(bold("BugLens Findings"));
    console.log(dim("─".repeat(48)));
    console.log("");
    findings.slice(0, pageSize).forEach((f, i) => {
      const selected = i === idx ? "❯" : " ";
      const line = `${selected} ${String(i + 1).padStart(2)}  ${f.severity.toUpperCase().padEnd(9)} ${f.id.padEnd(10)} ${f.title.slice(0, 32)}`;
      const fileLine = `    ${f.file}:${f.line}`;
      if (i === idx) {
        console.log(colors.brand(line));
        console.log(colors.brand(fileLine));
      } else {
        console.log(dim(line));
        console.log(dim(fileLine));
      }
    });
    console.log("");
    console.log(dim("↑↓ Navigate  Enter Select  q/Esc Exit"));
  };

  const renderDetail = async (f: Finding) => {
    console.clear();
    console.log(bold("Finding Details"));
    console.log(dim("─".repeat(48)));
    console.log("");
    console.log(`${bold(f.id)}  ${f.title}`);
    console.log("");
    console.log(`${dim("Severity".padEnd(12))} ${f.severity.toUpperCase()}  Confidence ${Math.round(f.confidence * 100)}%`);
    console.log(`${dim("File".padEnd(12))} ${f.file}:${f.line}`);
    console.log("");
    console.log(bold("Why:"));
    console.log(`  ${f.description}`);
    if (f.root_cause) console.log(`  ${f.root_cause}`);
    console.log("");
    if (f.impact) {
      console.log(bold("Impact:"));
      console.log(`  ${f.impact}`);
      console.log("");
    }
    console.log(bold("Recommended fix:"));
    console.log(`  ${f.recommendation}`);
    console.log("");
    if (f.evidence.length) {
      console.log(dim("Evidence:"));
      f.evidence.slice(0, 3).forEach((e) => console.log(dim(`  • ${e.slice(0, 80)}`)));
      console.log("");
    }
    console.log(bold("Actions:"));
    const actions = ["Explain with AI", "Generate fix", "Open report", "Back"];
    let aIdx = 0;
    const renderActions = () => {
      actions.forEach((a, i) => {
        const sel = i === aIdx ? "❯" : " ";
        console.log(i === aIdx ? colors.brand(`${sel} ${a}`) : dim(`  ${a}`));
      });
    };
    renderActions();
    console.log(dim("\n↑↓ Navigate  Enter Select  Esc Back"));

    return new Promise<string>((resolve) => {
      const onKey = (str: string, key: any) => {
        if (key.name === "up") {
          aIdx = (aIdx - 1 + actions.length) % actions.length;
          console.clear();
          console.log(bold("Finding Details"));
          console.log(dim("─".repeat(48)));
          console.log("");
          console.log(`${bold(f.id)}  ${f.title}`);
          console.log("");
          console.log(`${dim("Severity".padEnd(12))} ${f.severity.toUpperCase()}`);
          console.log(`${dim("File".padEnd(12))} ${f.file}:${f.line}`);
          console.log("");
          console.log(bold("Why:"));
          console.log(`  ${f.description}`);
          console.log("");
          console.log(bold("Recommended fix:"));
          console.log(`  ${f.recommendation}`);
          console.log("");
          renderActions();
          console.log(dim("\n↑↓ Navigate  Enter Select  Esc Back"));
        } else if (key.name === "down") {
          aIdx = (aIdx + 1) % actions.length;
          console.clear();
          console.log(bold("Finding Details"));
          console.log(dim("─".repeat(48)));
          console.log("");
          console.log(`${bold(f.id)}  ${f.title}`);
          console.log("");
          console.log(`${dim("Severity".padEnd(12))} ${f.severity.toUpperCase()}`);
          console.log(`${dim("File".padEnd(12))} ${f.file}:${f.line}`);
          console.log("");
          console.log(bold("Why:"));
          console.log(`  ${f.description}`);
          console.log("");
          console.log(bold("Recommended fix:"));
          console.log(`  ${f.recommendation}`);
          console.log("");
          renderActions();
          console.log(dim("\n↑↓ Navigate  Enter Select  Esc Back"));
        } else if (key.name === "return") {
          stdin.removeListener("keypress", onKey);
          resolve(actions[aIdx]);
        } else if (key.name === "escape" || str === "q") {
          stdin.removeListener("keypress", onKey);
          resolve("Back");
        }
      };
      stdin.on("keypress", onKey);
    });
  };

  // Enable raw mode for arrow keys
  const wasRaw = (stdin as any).isRaw;
  try {
    if (stdin.isTTY) (stdin as any).setRawMode(true);
    stdin.resume();
    const { emitKeypressEvents } = await import("node:readline");
    emitKeypressEvents(stdin);

    renderList();

    await new Promise<void>((resolve) => {
      const onKey = async (str: string, key: any) => {
        if (key.name === "up") {
          idx = (idx - 1 + findings.length) % findings.length;
          renderList();
        } else if (key.name === "down") {
          idx = (idx + 1) % findings.length;
          renderList();
        } else if (key.name === "return") {
          stdin.removeListener("keypress", onKey);
          const choice = await renderDetail(findings[idx]);
          if (choice === "Explain with AI") {
            console.clear();
            console.log(bold(`Explaining ${findings[idx].id}...`));
            const { scanProject } = await import("../../core/scanner/scan.js");
            // Reuse explain logic via AI
            console.log(dim(`File: ${findings[idx].file}:${findings[idx].line}`));
            console.log(dim("Use: buglens explain " + `${findings[idx].file}:${findings[idx].line} --ai`));
            console.log("");
            console.log(dim("Press any key to go back"));
            await new Promise<void>((res) => stdin.once("keypress", () => res()));
            renderList();
            stdin.on("keypress", onKey);
          } else if (choice === "Generate fix") {
            console.clear();
            console.log(bold(`Fix for ${findings[idx].id}`));
            console.log(dim(`Run: buglens fix . --dry-run`));
            console.log("");
            console.log(dim("Press any key to go back"));
            await new Promise<void>((res) => stdin.once("keypress", () => res()));
            renderList();
            stdin.on("keypress", onKey);
          } else if (choice === "Open report") {
            console.clear();
            console.log(dim("Report: run buglens report . --format html"));
            console.log("");
            console.log(dim("Press any key to go back"));
            await new Promise<void>((res) => stdin.once("keypress", () => res()));
            renderList();
            stdin.on("keypress", onKey);
          } else {
            renderList();
            stdin.on("keypress", onKey);
          }
        } else if (key.name === "escape" || str === "q") {
          stdin.removeListener("keypress", onKey);
          resolve();
        }
      };
      stdin.on("keypress", onKey);
    });
  } finally {
    if (stdin.isTTY) (stdin as any).setRawMode(wasRaw);
    stdin.pause();
    try { await rl.close(); } catch {}
    console.clear();
  }
}
