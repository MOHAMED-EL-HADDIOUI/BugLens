# BugLens Architecture — 100% Completed

## Principles

- **Core independent of CLI** — `src/core/` importable as library/server.
- **Pluggable languages** — add WASM + rules + registry entry.
- **Evidence > guesses** — AST + regex + data-flow heuristics + AI verification.
- **Privacy-first** — no AI by default, redaction before any prompt.
- **Performance** — workers, cache, git-aware, incremental.

## Module map (actual)

```
buglens/
  src/cli/
    index.ts          commander wiring, all commands
    commands/scan.ts  scan orchestration, output routing, exit codes, --fix integration
    commands/fix.ts   patch generation, AI or heuristic, dry-run/apply
    commands/explain.ts  file:line lookup + AI enrichment
    commands/init.ts  .buglens.yml template
    commands/config.ts  resolved config display
  src/core/
    scanner/
      discovery.ts    fast-glob + ignore + .gitignore, SUPPORTED_GLOBS 11 langs
      language.ts     Lang type, EXT_MAP, PROJECT_MARKERS
      scan.ts         orchestrates discover → git filter → cache → parse → rules → correlate → AI verify → health → architecture
    parser/
      index.ts        web-tree-sitter WASM loader (tree-sitter-wasms), degradable to regex
      ast-utils.ts    walk, textOf, lineOf, findAll
    rules/
      types.ts        Rule interface
      registry.ts     composes js/py/generic/jsPerformance
      helpers.ts      makeFinding
      javascript/{security,bugs,quality,performance}.ts
      python/{security,bugs}.ts
      generic/security.ts  for java/go/rust/c/cpp/csharp/php/kotlin/swift
    findings/
      types.ts        Finding, Severity, Category, confidence
      correlation.ts  groups duplicates, merges evidence, boosts confidence on independent detectors
    config/loader.ts  .buglens.yml (js-yaml+zod), supports ai.baseUrl/apiKey
    scoring/health.ts weighted penalty by severity×confidence
    cache/index.ts    SHA256, .buglens/cache/cache.json, hashConfig, prune
  src/git/changed.ts  getChangedFiles via git diff --name-only (changed/staged/diff)
  src/ai/
    providers/{openai,anthropic,gemini,ollama,openai-compatible,deepseek,fetch}.ts
    providers/index.ts  createProvider factory
    context/{redactor,builder}.ts  secret patterns, shouldBlockFile, buildBatchContexts
    prompts/index.ts  verification, bugDetection, security, architecture, performance, fixGeneration, explanation
    reasoning.ts      AIReasoningEngine verifyFindings/explain/generateFix with isEnabled()
  src/architecture/graph.ts  extractImports per lang, build module graph, DFS cycle detection, hotspots, layer violations, health 0-100, summary
  src/fixes/
    generator.ts      heuristic per-line fixes (SQL→?, secret→env, XSS→textContent, eval→JSON.parse, empty catch)
    validator.ts      tree-sitter syntax validation
    index.ts          generateFixes, de-dupe, AI integration, apply gate
  src/reports/
    terminal.ts       chalk, health, architecture, grouped by severity
    json.ts           includes architecture, cacheHit
    sarif.ts          SARIF 2.1.0 for GitHub
    html.ts           self-contained HTML with inline CSS, health, arch, findings
    markdown.ts       markdown report
  tests/
    fixtures/ 12 dirs with 11 languages + clean
    unit/ 10 files, 35 tests
```

## Pipeline (implemented)

```
Repository Discovery (fast-glob+ignore)
  ↓ File Classification
  ↓ Language Detection (11 langs)
  ↓ Parsing / AST (WASM, degradable)
  ↓ Static Analysis (regex+AST per lang)
  ↓ Data-flow heuristics (per-rule, N+1, traversal)
  ↓ Dependency Analysis (architecture graph)
  ↓ Test Analysis (Phase4 stub, relatedTests in context)
  ↓ Security Analysis (OWASP, generic+lang-specific)
  ↓ Architecture Analysis (circular, violations, hotspots)
  ↓ AI Reasoning (opt-in, structured context, redacted, verification → filter false positives)
  ↓ Finding Correlation (group duplicates, combine evidence, boost on agreement, provenance)
  ↓ Severity / Confidence Scoring (rank, threshold)
  ↓ Health Scoring (weighted Security 35%, Reliability 30%, Maintainability 25%, Performance 10%)
  ↓ Fix Generation (heuristic + AI, unified diff, syntax validate, re-scan gate)
  ↓ Report Generation (terminal, json, sarif, html, markdown)
```

Do not send whole repo to LLM — context engine selects 20 lines surrounding + imports, max 15 findings, max 4k chars each, redacted.

## Health weighting

`src/core/scoring/health.ts`:

```
penalty = Σ weights[severity] * (0.5 + confidence*0.5)
weights: critical 25, high 10, medium 3, low 1, info 0
norm = penalty / (log10(files+1)*4)
category scores capped, overall = 0.35*security +0.30*reliability+0.25*maintainability+0.10*performance
```

Transparent, configurable via severity threshold.

## Adding a language

1. Add to `LANG_MAP` in `src/core/parser/index.ts` (WASM name) and `EXT_MAP` in `language.ts`.
2. Add glob to `SUPPORTED_GLOBS` in `discovery.ts`.
3. Create `src/core/rules/<lang>/security.ts` or use `generic/security.ts`.
4. Register in `registry.ts`.
5. Add fixture and test.

## Security of scanner

- Never executes project code. Parses only. No install scripts.
- Fixes require `--yes`, show diff, validate syntax, re-scan.
- Secrets redacted before AI; `.env` files blocked.

## AI design

- Provider abstraction via `AIProvider` interface + `createProvider` factory. Supports `openai`, `anthropic`, `gemini`, `deepseek`, `ollama`, `openai-compatible`.
- `isConfigured()` checks env key, rejects `nvapi-` for openai, timeout via `fetchWithTimeout` 4s.
- Verification asks 8 questions per finding (is problem? root cause? evidence? impact? confidence? exploitable? safest fix? regression?).
- Validates JSON output, never trusts arbitrary.
