import ora, { type Ora } from "ora";
import { detectTerminal } from "./terminal.js";
import { colors } from "./colors.js";

export type BrandedSpinner = {
  start: (msg?: string) => void;
  update: (msg: string) => void;
  succeed: (msg?: string) => void;
  fail: (msg?: string) => void;
  info: (msg: string) => void;
  warn: (msg: string) => void;
  stop: () => void;
  isSpinning: boolean;
};

const PHASES = [
  "Discovering repository",
  "Mapping architecture",
  "Parsing source code",
  "Running security analysis",
  "Detecting reliability issues",
  "Checking performance",
  "Building dependency graph",
  "Running AI verification",
  "Correlating findings",
  "Generating fixes",
];

export function createBrandedSpinner(caps = detectTerminal()): BrandedSpinner {
  const isCI = caps.isCI || !caps.isInteractive;
  let oraInst: Ora | null = null;

  if (!isCI && caps.isInteractive) {
    oraInst = ora({ spinner: "dots", color: "magenta" });
  }

  let spinning = false;

  return {
    start(msg) {
      if (oraInst) {
        oraInst.text = msg ?? "Working...";
        oraInst.start();
        spinning = true;
      } else if (msg) {
        // CI fallback: simple log to stderr (keep stdout clean for JSON)
        process.stderr.write(`◉ ${msg}\n`);
      }
    },
    update(msg) {
      if (oraInst && spinning) oraInst.text = msg;
      else if (!isCI) process.stderr.write(`◉ ${msg}\n`);
    },
    succeed(msg) {
      if (oraInst && spinning) {
        oraInst.succeed(msg);
        spinning = false;
      } else if (msg) {
        const ok = caps.supportsAnsi ? "✓" : "v";
        const out = caps.supportsColor ? colors.success(ok) + ` ${msg}` : `${ok} ${msg}`;
        process.stderr.write(out + "\n");
      }
    },
    fail(msg) {
      if (oraInst && spinning) {
        oraInst.fail(msg);
        spinning = false;
      } else if (msg) {
        const x = caps.supportsAnsi ? "✗" : "x";
        process.stderr.write(`${x} ${msg}\n`);
      }
    },
    info(msg) {
      if (oraInst && spinning) oraInst.info(msg);
      else process.stderr.write(`${colors.dim("ℹ")} ${msg}\n`);
    },
    warn(msg) {
      if (oraInst && spinning) oraInst.warn(msg);
      else process.stderr.write(`${colors.warning("⚠")} ${msg}\n`);
    },
    stop() {
      if (oraInst && spinning) {
        oraInst.stop();
        spinning = false;
      }
    },
    get isSpinning() {
      return spinning;
    },
  };
}

export function getBrandedPhases(): string[] {
  return [...PHASES];
}
