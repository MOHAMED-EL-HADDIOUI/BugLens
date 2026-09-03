import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export interface GitOpts {
  root: string;
  staged?: boolean;
  changed?: boolean;
  diff?: string; // e.g. HEAD~1, origin/main
}

function isGitRepo(root: string): boolean {
  return existsSync(join(root, ".git"));
}

function git(args: string, root: string): string {
  try {
    return execSync(`git ${args}`, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

export function getChangedFiles(opts: GitOpts): string[] | null {
  if (!isGitRepo(opts.root)) return null;

  let out = "";
  if (opts.staged) {
    out = git("diff --cached --name-only --diff-filter=ACMRT", opts.root);
  } else if (opts.diff) {
    // diff against given ref: e.g. HEAD~1
    out = git(`diff --name-only --diff-filter=ACMRT ${opts.diff}`, opts.root);
  } else if (opts.changed) {
    // changed = unstaged + staged vs HEAD + untracked?
    const unstaged = git("diff --name-only --diff-filter=ACMRT", opts.root);
    const staged = git("diff --cached --name-only --diff-filter=ACMRT", opts.root);
    const untracked = git("ls-files --others --exclude-standard", opts.root);
    out = [unstaged, staged, untracked].filter(Boolean).join("\n");
  } else {
    return null;
  }

  if (!out) return [];
  return out.split("\n").map((s) => s.trim()).filter(Boolean);
}

export function getGitInfo(root: string): { isRepo: boolean; branch?: string; commit?: string } {
  if (!isGitRepo(root)) return { isRepo: false };
  const branch = git("rev-parse --abbrev-ref HEAD", root) || undefined;
  const commit = git("rev-parse --short HEAD", root) || undefined;
  return { isRepo: true, branch, commit };
}
