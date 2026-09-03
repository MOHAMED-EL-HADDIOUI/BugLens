import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";

export type ProgressPhase = {
  index: number;
  total: number;
  label: string;
};

export function formatPhase(phase: ProgressPhase, caps = detectTerminal()): string {
  const { index, total, label } = phase;
  const prefix = `[${index}/${total}]`;
  if (caps.isCI || !caps.isInteractive) {
    return `${prefix} ${label}`;
  }
  return `${colors.dim(prefix)} ${label}`;
}

export function renderProgressBar(percent: number, width = 24, caps = detectTerminal()): string {
  const filled = Math.round((percent / 100) * width);
  const empty = width - filled;
  const barFilled = "█".repeat(filled);
  const barEmpty = "░".repeat(empty);
  if (!caps.supportsAnsi) {
    return `[${"#".repeat(filled)}${"-".repeat(empty)}] ${percent}%`;
  }
  const color = percent >= 80 ? colors.success : percent >= 50 ? colors.warning : colors.danger;
  return `${color(barFilled)}${colors.dim(barEmpty)} ${colors.dim(`${percent}%`)}`;
}

export class PhaseProgress {
  private total: number;
  private current = 0;
  private caps = detectTerminal();
  private startTime = Date.now();
  private timings: Map<string, number> = new Map();

  constructor(total: number, caps = detectTerminal()) {
    this.total = total;
    this.caps = caps;
  }

  next(label: string): void {
    this.current++;
    const phase: ProgressPhase = { index: this.current, total: this.total, label };
    const line = formatPhase(phase, this.caps);
    if (this.caps.isCI || !this.caps.isInteractive) {
      process.stderr.write(line + "\n");
    } else {
      // Use info via stderr to keep stdout clean
      process.stderr.write(line + "\n");
    }
    this.timings.set(label, Date.now() - this.startTime);
  }

  getTimings(): Map<string, number> {
    return this.timings;
  }
}
