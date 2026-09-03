import chalk from "chalk";
import { detectTerminal } from "./terminal.js";

let caps = detectTerminal();

export function refreshCaps() {
  caps = detectTerminal();
}

function wrap(fn: (s: string) => string): (s: string) => string {
  return (s: string) => {
    if (!caps.supportsColor) return s;
    return fn(s);
  };
}

export const colors = {
  // Brand palette — deep indigo / cyan accent, accessible on dark terminals
  brand: wrap(chalk.hex("#6C5CE7").bold),
  brandDim: wrap(chalk.hex("#A29BFE")),
  accent: wrap(chalk.hex("#00CEC9")),
  success: wrap(chalk.hex("#00B894")),
  warning: wrap(chalk.hex("#FDCB6E")),
  danger: wrap(chalk.hex("#E17055")),
  critical: wrap(chalk.bgHex("#D63031").hex("#FFFFFF").bold),
  high: wrap(chalk.hex("#E17055").bold),
  medium: wrap(chalk.hex("#FDCB6E").bold),
  low: wrap(chalk.hex("#0984E3")),
  info: wrap(chalk.hex("#636E72")),
  dim: wrap(chalk.dim),
  bold: wrap(chalk.bold),
  underline: wrap(chalk.underline),
  gray: wrap(chalk.gray),
  white: wrap(chalk.white),
};

export function severityColor(sev: string): (s: string) => string {
  switch (sev) {
    case "critical": return colors.critical;
    case "high": return colors.high;
    case "medium": return colors.medium;
    case "low": return colors.low;
    default: return colors.info;
  }
}
