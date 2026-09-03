import { detectTerminal, shouldAnimate } from "./terminal.js";
import { colors } from "./colors.js";
import { theme } from "./theme.js";

const STEPS = [
  "Core engine",
  "Language analyzers",
  "Security rules",
  "AI reasoning",
  "Fix engine",
];

function sleep(ms: number): Promise<void> {
  return new Promise((res) => setTimeout(res, ms));
}

export async function runStartupAnimation(caps = detectTerminal()): Promise<void> {
  if (!shouldAnimate(caps)) return;
  const budget = theme.animationBudgetMs;
  const stepDelay = Math.max(40, Math.min(120, Math.floor((budget - 100) / STEPS.length)));
  // Print initializing line
  process.stdout.write(colors.dim("Initializing BugLens...\n"));
  for (const step of STEPS) {
    await sleep(stepDelay);
    // Use ✓ if supportsAnsi else v
    const ok = caps.supportsAnsi ? "✓" : "v";
    const colorOk = caps.supportsColor ? colors.success(ok) : ok;
    process.stdout.write(`${colorOk} ${step}\n`);
  }
  await sleep(60);
  const ready = caps.supportsColor ? colors.success("Ready.") : "Ready.";
  process.stdout.write(`${ready}\n\n`);
  // Ensure total within 300-800ms: if too fast, add small pad
  // Our loop already approx 5*~80 + 100 = ~500ms within budget
}

export function getAnimationBudget(): number {
  return theme.animationBudgetMs;
}
