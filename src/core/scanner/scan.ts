import { readFileSync } from "node:fs";
import { correlate } from "../findings/correlation.js";
import type { Finding, Severity } from "../findings/types.js";
import { discoverFiles } from "./discovery.js";
import { loadConfig } from "../config/loader.js";
import { getRulesForLanguage } from "../rules/registry.js";
import { parseFile } from "../parser/index.js";
import { computeHealth, type HealthScore } from "../scoring/health.js";
import { getChangedFiles } from "../../git/changed.js";
import { loadCache, saveCache, hashContent, hashConfig, getCached, setCached } from "../cache/index.js";
import { buildArchitectureGraph, type ArchitectureReport } from "../../architecture/graph.js";
import { detectTests, type TestInfo } from "../test-detector.js";
import { addFingerprints } from "../findings/fingerprint.js";
import { loadBaseline, diffBaseline } from "../baseline.js";
import { analyzeSemantic, type SemanticResult } from "../semantic/index.js";

export interface ScanOptions {
  path: string;
  severityMin?: Severity;
  language?: string;
  exclude?: string[];
  include?: string[];
  configPath?: string;
  noAi?: boolean;
  aiEnabled?: boolean;
  workers?: number;
  deep?: boolean;
  useCache?: boolean;
  changed?: boolean;
  staged?: boolean;
  diff?: string;
  format?: string;
  onPhase?: (phase: string, index: number, total: number) => void;
  verbose?: boolean;
  semantic?: boolean;
  baseline?: boolean;
  failOnNew?: boolean;
}

export interface ScanResult {
  root: string;
  filesScanned: number;
  filesCached?: number;
  languages: string[];
  findings: Finding[];
  health: HealthScore;
  durationMs: number;
  configPath?: string;
  architecture?: ArchitectureReport;
  cacheHit?: number;
  gitFiltered?: boolean;
  aiEnabled?: boolean;
  aiFiltered?: number;
  aiProvider?: string;
  secretsRedacted?: number;
  tests?: TestInfo;
  timings?: Map<string, number>;
  semantic?: SemanticResult;
  baselineDiff?: ReturnType<typeof diffBaseline>;
  isRegression?: boolean;
}

function rankOf(s: Severity): number {
  return ({ critical: 5, high: 4, medium: 3, low: 2, info: 1 } as const)[s] ?? 0;
}

async function processFile(
  file: { absPath: string; relPath: string; language: string },
  code: string,
  config: ReturnType<typeof loadConfig>,
  severityMin: Severity,
  useCache: boolean,
  cacheStore: ReturnType<typeof loadCache> | null,
  configHash: string
): Promise<{ findings: Finding[]; fromCache: boolean; parsed: any; code: string }> {
  const hash = hashContent(code);
  if (useCache && cacheStore) {
    const cached = getCached(cacheStore, file.relPath, hash, configHash);
    if (cached) {
      const filtered = cached.filter((f) => rankOf(f.severity) >= rankOf(severityMin));
      return { findings: filtered, fromCache: true, parsed: null, code };
    }
  }
  if (code.length > 1_000_000 || code.includes("\0")) {
    if (useCache && cacheStore) setCached(cacheStore, file.relPath, hash, [], configHash, Date.now());
    return { findings: [], fromCache: false, parsed: null, code };
  }
  const parsed = await parseFile(file.absPath, file.language).catch(() => null);
  const rules = getRulesForLanguage(file.language).filter((r) => {
    if (r.category === "security" && config.rules?.security === false) return false;
    if (r.category === "bug" && config.rules?.bugs === false) return false;
    if (r.category === "quality" && config.rules?.quality === false) return false;
    if (r.category === "performance" && config.rules?.performance === false) return false;
    if (r.category === "architecture" && config.rules?.architecture === false) return false;
    return true;
  });
  const findings: Finding[] = [];
  for (const rule of rules) {
    try {
      const res = await rule.check({ relPath: file.relPath, absPath: file.absPath, language: file.language, parsed, code });
      for (const f of res) {
        if (rankOf(f.severity) < rankOf(severityMin)) continue;
        findings.push(f);
      }
    } catch {}
  }
  if (useCache && cacheStore) setCached(cacheStore, file.relPath, hash, findings, configHash, Date.now());
  return { findings, fromCache: false, parsed, code };
}

export async function scanProject(opts: ScanOptions): Promise<ScanResult> {
  const started = Date.now();
  const timings = new Map<string, number>();
  const totalPhases = 8;
  let phaseIdx = 0;
  const emitPhase = (label: string) => {
    phaseIdx++;
    if (opts.onPhase) opts.onPhase(label, phaseIdx, totalPhases);
    timings.set(label, Date.now() - started);
  };
  const config = loadConfig(opts.path, opts.configPath);
  const severityMin = opts.severityMin ?? (config.severity?.minimum as Severity) ?? "low";
  const useCache = opts.useCache !== false;
  const configHash = hashConfig(config);
  const semanticEnabled = opts.semantic ?? (config as any).semantic?.enabled ?? true;

  emitPhase("Discovering files");
  let discovered = await discoverFiles({
    root: opts.path,
    exclude: [...(config.scan?.exclude ?? []), ...(opts.exclude ?? [])],
    include: opts.include ?? config.scan?.include,
  });

  // Git-aware filtering
  let gitFiltered = false;
  if (opts.changed || opts.staged || opts.diff) {
    const changed = getChangedFiles({ root: opts.path, changed: opts.changed, staged: opts.staged, diff: opts.diff });
    if (changed !== null) {
      gitFiltered = true;
      const set = new Set(changed.map((p) => p.replace(/\\/g, "/")));
      discovered = discovered.filter((f) => set.has(f.relPath));
    }
  }

  // Semantic diff: if --changed and semantic enabled, expand to affected dependents
  if (opts.changed && semanticEnabled && discovered.length > 0 && discovered.length < 20) {
    try {
      // Find dependents via simple import grep (lightweight)
      const changedFiles = new Set(discovered.map((f) => f.relPath));
      const allFiles = await discoverFiles({ root: opts.path, exclude: [...(config.scan?.exclude ?? []), ...(opts.exclude ?? [])] });
      const affected = new Set<string>(changedFiles);
      for (const f of allFiles) {
        if (changedFiles.has(f.relPath)) continue;
        try {
          const code = readFileSync(f.absPath, "utf8");
          for (const cf of changedFiles) {
            const base = cf.split("/").pop()?.replace(/\.[^.]+$/, "") ?? "";
            if (base && code.includes(base)) affected.add(f.relPath);
          }
        } catch {}
      }
      if (affected.size > discovered.length) {
        discovered = allFiles.filter((f) => affected.has(f.relPath));
      }
    } catch {}
  }

  let files = discovered;
  if (opts.language) {
    const lang = opts.language.toLowerCase();
    const norm = lang === "c#" || lang === "c_sharp" ? "csharp" : lang;
    files = files.filter((f) => f.language === norm || (norm === "typescript" && f.language === "tsx") || (norm === "csharp" && f.language === "csharp"));
  }

  emitPhase("Parsing AST");
  const cacheStore = useCache ? loadCache(opts.path) : null;

  const allFindings: Finding[] = [];
  const langSet = new Set<string>();
  let cacheHits = 0;
  const workers = Math.max(1, opts.workers ?? 8);

  const queue = [...files];
  const results: Finding[][] = [];
  const parsedFiles = new Map<string, any>();
  const codeByFile = new Map<string, string>();

  async function worker() {
    while (queue.length) {
      const file = queue.shift();
      if (!file) break;
      langSet.add(file.language);
      let code: string;
      try {
        code = readFileSync(file.absPath, "utf8");
      } catch {
        continue;
      }
      codeByFile.set(file.relPath, code);
      const { findings, fromCache, parsed } = await processFile(file, code, config, severityMin, useCache, cacheStore, configHash);
      parsedFiles.set(file.relPath, parsed);
      if (fromCache) cacheHits++;
      results.push(findings);
    }
  }

  const pool: Promise<void>[] = [];
  for (let i = 0; i < Math.min(workers, files.length || 1); i++) pool.push(worker());
  await Promise.all(pool);

  emitPhase("Running rules");
  for (const arr of results) allFindings.push(...arr);

  if (useCache && cacheStore) {
    const alive = new Set(files.map((f) => f.relPath));
    for (const key of Object.keys(cacheStore.entries)) {
      if (!alive.has(key)) delete cacheStore.entries[key];
    }
    saveCache(opts.path, cacheStore);
  }

  emitPhase("Running security analysis");
  let correlated = correlate(allFindings);
  let filtered = correlated.filter((f) => rankOf(f.severity) >= rankOf(severityMin));

  // Semantic analysis (additive)
  let semantic: SemanticResult | undefined;
  if (semanticEnabled) {
    try {
      emitPhase("AI verification"); // will be overwritten, but keep order
      // Actually semantic is before AI, we reuse this phase for semantic
      const semanticResult = await analyzeSemantic({
        root: opts.path,
        files,
        parsedFiles,
        codeByFile,
        useCache,
        configPath: opts.configPath,
      });
      semantic = semanticResult;
      // Convert semantic paths to findings (additive, high-confidence)
      for (const path of semantic.enrichedPaths) {
        if (path.sanitized) continue;
        if (path.confidence < 0.7) continue;
        const sinkCat = path.sink.category ?? "unknown";
        const sourceCat = path.source.category ?? "web";
        let id = "SEC-002";
        let title = "Semantic SQL injection";
        let severity: Severity = "high";
        let category: any = "security";
        if (sinkCat === "shell") { id = "SEC-004"; title = "Semantic command injection"; }
        else if (sinkCat === "html") { id = "SEC-003"; title = "Semantic XSS"; }
        else if (sinkCat === "path") { id = "SEC-007"; title = "Semantic path traversal"; }
        else if (sinkCat === "ssrf") { id = "SEC-009"; title = "Semantic SSRF"; severity = "high"; }
        else if (sinkCat === "logging" && sourceCat === "env") { id = "SEC-008"; title = "Sensitive information disclosure"; severity = "medium"; }

        // Enrich existing rule finding at same sink with semantic evidence (no duplicate)
        const existing = filtered.find((f) => f.file === path.sink.file && Math.abs(f.line - path.sink.line) <= 2 && ["SEC-002", "SEC-004", "SEC-003", "SEC-007", "SEC-009", "SEC-008"].includes(f.id));
        if (existing && !existing.semantic) {
          existing.semantic = {
            sources: [path.source],
            sinks: [path.sink],
            paths: [path],
            sanitizers: [],
            callChain: path.callChain.map((c) => ({ caller: c.caller, callee: c.callee, file: c.file, line: c.line, confidence: c.confidence })),
          };
          existing.evidence = [
            ...existing.evidence,
            `Source: ${path.source.file}:${path.source.line} ${path.source.code}`,
            ...path.intermediates.map((n) => `Propagation: ${n.file}:${n.line} ${n.code}`),
            `Sink: ${path.sink.file}:${path.sink.line} ${path.sink.code}`,
          ];
          if (!existing.detectors.includes("semantic")) existing.detectors.push("semantic");
          continue;
        }
        // Avoid duplicate with existing findings
        const exists = filtered.some((f) => f.file === path.sink.file && f.line === path.sink.line && f.id === id);
        if (exists) continue;

        // Confidence model: +0.20 exact source, +0.20 propagation, +0.20 sink, +0.15 call chain, +0.15 no sanitizer, +0.10 AI
        const { semanticConfidence } = await import("../semantic/index.js");
        const hasChain = path.callChain.length > 0;
        const conf = semanticConfidence(path, hasChain, false, false);

        const finding: Finding = {
          id,
          category,
          severity,
          confidence: conf,
          title,
          file: path.sink.file,
          line: path.sink.line,
          code: path.sink.code,
          description: `Taint path: ${path.source.variable ?? sourceCat} → ${path.sink.code.slice(0, 40)}`,
          root_cause: `Untrusted ${sourceCat} reaches ${sinkCat} sink without sanitization`,
          impact: sinkCat === "sql" ? "SQL injection" : sinkCat === "shell" ? "Command injection" : sinkCat === "html" ? "XSS" : "Security vulnerability",
          evidence: [
            `Source: ${path.source.file}:${path.source.line} ${path.source.code}`,
            ...path.intermediates.map((n) => `Propagation: ${n.file}:${n.line} ${n.code}`),
            `Sink: ${path.sink.file}:${path.sink.line} ${path.sink.code}`,
            ...(hasChain ? [`Call chain: ${path.callChain.map((c) => `${c.caller}->${c.callee}`).join(" → ")}`] : []),
            `Sanitizer: none`,
          ],
          recommendation: sinkCat === "sql" ? "Use parameterized queries" : sinkCat === "shell" ? "Validate and sanitize, avoid shell" : "Sanitize input or use safe API",
          detectors: [id, "semantic"],
          language: files.find((f) => f.relPath === path.sink.file)?.language,
          semantic: {
            sources: [path.source],
            sinks: [path.sink],
            paths: [path],
            sanitizers: [],
            callChain: path.callChain.map((c) => ({ caller: c.caller, callee: c.callee, file: c.file, line: c.line, confidence: c.confidence })),
          },
        };
        filtered.push(finding);
      }
    } catch (e) {
      // Semantic failure should not block scan
      if (opts.verbose) console.error("Semantic analysis failed", e);
    }
  }

  emitPhase("AI verification");
  let aiFindingsFiltered = 0;
  let aiSecretsRedacted = 0;
  let aiProvider: string | undefined = undefined;
  if (opts.aiEnabled) {
    aiProvider = (config.ai?.provider as string) ?? "anthropic";
    try {
      const { AIReasoningEngine } = await import("../../ai/reasoning.js");
      const providerCfg = {
        provider: aiProvider,
        model: config.ai?.model ?? process.env.MODEL ?? process.env.ANTHROPIC_DEFAULT_SONNET_MODEL ?? "z-ai/glm-5.3-free",
        temperature: config.ai?.temperature ?? 0,
        baseUrl: (config.ai as any)?.baseUrl ?? process.env.ANTHROPIC_BASE_URL ?? "https://api.tokenrouter.com",
        apiKey: (config.ai as any)?.apiKey ?? process.env.ANTHROPIC_AUTH_TOKEN ?? process.env.OPENAI_API_KEY ?? process.env.ANTHROPIC_API_KEY ?? process.env.GEMINI_API_KEY,
      };
      try {
        const { redactSecrets } = await import("../../ai/context/redactor.js");
        for (const f of filtered.slice(0, 15)) {
          const { count } = redactSecrets(f.code ?? "");
          aiSecretsRedacted += count;
        }
      } catch {}
      const engine = new AIReasoningEngine(providerCfg);
      if (engine.isEnabled()) {
        const verifications = await engine.verifyFindings(filtered, opts.path, files);
        const kept: typeof filtered = [];
        for (const f of filtered) {
          const key = `${f.file}:${f.line}:${f.title}`;
          const v = verifications.get(key);
          if (!v) { kept.push(f); continue; }
          if (v.verdict === "false_positive") { aiFindingsFiltered++; continue; }
          if (v.verdict === "uncertain") {
            kept.push({ ...f, confidence: Math.min(f.confidence, 0.55), evidence: [...f.evidence, `AI: ${v.reasoning}`] });
          } else if (v.verdict === "confirmed" || v.verdict === "likely") {
            kept.push({ ...f, confidence: Math.min(0.99, Math.max(f.confidence, v.confidence)), evidence: [...f.evidence, `AI verified: ${v.reasoning}`] });
          } else {
            kept.push(f);
          }
        }
        filtered = kept;
      }
    } catch {}
  }

  emitPhase("Building dependency graph");
  let architecture: any | undefined;
  try {
    architecture = buildArchitectureGraph(files, opts.path);
    // Extend with semantic stats
    if (semantic) {
      architecture = {
        ...architecture,
        semantic: {
          symbols: semantic.stats.symbols,
          calls: semantic.stats.calls,
          paths: semantic.stats.paths,
          securityPaths: semantic.stats.securityPaths,
        },
      };
    }
  } catch {}

  emitPhase("Checking tests");
  let tests: any | undefined;
  try {
    tests = await detectTests(opts.path);
  } catch {}

  // Fingerprinting (semantic) — stable across line changes
  filtered = addFingerprints(filtered);

  emitPhase("Generating report");
  const health = computeHealth(filtered, files.length, tests?.count);

  // Baseline / regression gate
  let baselineDiff: ReturnType<typeof diffBaseline> | undefined;
  let isRegression = false;
  if (opts.baseline || opts.failOnNew) {
    const baseline = loadBaseline(opts.path);
    baselineDiff = diffBaseline(baseline, filtered);
    if (opts.failOnNew) {
      const newHigh = baselineDiff.newFindings.filter((f) => f.severity === "high" || f.severity === "critical").length;
      isRegression = newHigh > 0;
    }
  }

  timings.set("Total", Date.now() - started);

  return {
    root: opts.path,
    filesScanned: files.length,
    filesCached: cacheHits,
    languages: [...langSet],
    findings: filtered,
    health,
    durationMs: Date.now() - started,
    configPath: (config as any)._path,
    architecture,
    cacheHit: cacheHits,
    gitFiltered,
    aiEnabled: !!opts.aiEnabled,
    aiFiltered: aiFindingsFiltered,
    aiProvider,
    secretsRedacted: aiSecretsRedacted,
    tests,
    timings,
    semantic,
    baselineDiff,
    isRegression,
  };
}
