import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";

export type MenuOption = {
  label: string;
  value: string;
  hint?: string;
  action?: () => Promise<void> | void;
};

export async function showMenu(title: string, options: MenuOption[], caps = detectTerminal()): Promise<string | null> {
  const dim = caps.supportsColor ? colors.dim : (s: string) => s;
  const bold = caps.supportsColor ? colors.bold : (s: string) => s;

  if (!caps.isInteractive || caps.isCI || !!process.env.BUGLENS_NO_ANIMATION) {
    // Fallback: simple numbered list, no raw mode
    console.log(bold(title));
    console.log("");
    options.forEach((opt, i) => {
      console.log(`  ${i + 1}. ${opt.label}${opt.hint ? dim(` — ${opt.hint}`) : ""}`);
    });
    console.log("");
    const rl = createInterface({ input: stdin, output: stdout });
    const answer = await rl.question(dim("Select [1-" + options.length + "] or q to exit: "));
    await rl.close();
    if (answer.trim().toLowerCase() === "q" || answer.trim() === "") return null;
    const idx = parseInt(answer.trim(), 10) - 1;
    if (idx >= 0 && idx < options.length) return options[idx].value;
    return null;
  }

  // Interactive with arrow keys
  let selected = 0;
  const render = () => {
    console.clear();
    console.log(bold(title));
    console.log("");
    options.forEach((opt, i) => {
      const isSel = i === selected;
      const prefix = isSel ? "❯" : " ";
      const line = `${prefix} ${opt.label}${opt.hint ? `  ${dim(opt.hint)}` : ""}`;
      console.log(isSel ? colors.brand(line) : dim(line));
    });
    console.log("");
    console.log(dim("↑↓ Navigate  Enter Select  Esc/q Exit"));
  };

  render();

  const wasRaw = (stdin as any).isRaw;
  try {
    if (stdin.isTTY) (stdin as any).setRawMode(true);
    stdin.resume();
    const { emitKeypressEvents } = await import("node:readline");
    emitKeypressEvents(stdin);

    return await new Promise<string | null>((resolve) => {
      const onKey = (str: string, key: any) => {
        if (key.name === "up") {
          selected = (selected - 1 + options.length) % options.length;
          render();
        } else if (key.name === "down") {
          selected = (selected + 1) % options.length;
          render();
        } else if (key.name === "return") {
          stdin.removeListener("keypress", onKey);
          resolve(options[selected].value);
        } else if (key.name === "escape" || str === "q" || (key.ctrl && key.name === "c")) {
          stdin.removeListener("keypress", onKey);
          resolve(null);
        }
      };
      stdin.on("keypress", onKey);
    });
  } finally {
    if (stdin.isTTY) (stdin as any).setRawMode(wasRaw);
    stdin.pause();
  }
}
