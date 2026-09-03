export interface TerminalCaps {
  isTTY: boolean;
  isInteractive: boolean;
  isCI: boolean;
  isWindows: boolean;
  supportsColor: boolean;
  supportsAnsi: boolean;
  noColor: boolean;
  forceColor: boolean;
  term: string | undefined;
  stdoutTTY: boolean;
  stderrTTY: boolean;
  columns: number;
}

export function detectCI(): boolean {
  return !!(
    process.env.CI ||
    process.env.CONTINUOUS_INTEGRATION ||
    process.env.GITHUB_ACTIONS ||
    process.env.GITLAB_CI ||
    process.env.TF_BUILD ||
    process.env.CIRCLECI ||
    process.env.TRAVIS ||
    process.env.JENKINS_URL
  );
}

export function detectTerminal(): TerminalCaps {
  const isCI = detectCI();
  const noColor = !!process.env.NO_COLOR || process.env.FORCE_COLOR === "0";
  const forceColor = !!process.env.FORCE_COLOR && process.env.FORCE_COLOR !== "0";
  const term = process.env.TERM;
  const isWindows = process.platform === "win32";
  const stdoutTTY = !!process.stdout.isTTY;
  const stderrTTY = !!process.stderr.isTTY;
  const isTTY = stdoutTTY && !isCI; // interactive only if stdout is tty and not CI
  const isInteractive = isTTY && !noColor;
  // Supports color if TTY and not NO_COLOR, or FORCE_COLOR, or typical TERM
  let supportsColor = false;
  if (forceColor) supportsColor = true;
  else if (noColor) supportsColor = false;
  else if (!stdoutTTY) supportsColor = false;
  else if (term === "dumb") supportsColor = false;
  else supportsColor = true;
  // ANSI support similar but Windows older terminals may not; but modern Windows supports ANSI
  let supportsAnsi = supportsColor;
  if (isWindows && !process.env.WT_SESSION && term === "dumb") supportsAnsi = false;
  // CI deterministic -> disable ANSI animations even if supportsAnsi true, but keep colors if forced
  if (isCI) {
    // Keep colors if FORCE_COLOR, but disable interactive
  }
  const columns = process.stdout.columns ?? 80;
  return {
    isTTY,
    isInteractive,
    isCI,
    isWindows,
    supportsColor,
    supportsAnsi,
    noColor,
    forceColor,
    term,
    stdoutTTY,
    stderrTTY,
    columns,
  };
}

export function isRedirected(): boolean {
  return !process.stdout.isTTY;
}

export function shouldUseAnsi(caps?: TerminalCaps): boolean {
  const c = caps ?? detectTerminal();
  return c.supportsAnsi && c.isInteractive && !c.isCI && !c.noColor;
}

export function shouldAnimate(caps?: TerminalCaps): boolean {
  const c = caps ?? detectTerminal();
  if (process.env.BUGLENS_NO_ANIMATION) return false;
  return c.isInteractive && c.supportsAnsi && !c.isCI && !c.noColor;
}
