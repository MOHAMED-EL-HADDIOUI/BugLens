# Changelog

## 0.1.0 — 2026-09-03 (Phase 1-5 Complete — 100%)

- **CLI** `buglens scan|fix|explain|report|init|config|version` with all vision flags (`--path,--language,--severity,--format,--output,--json,--sarif,--html,--quiet,--verbose,--deep,--ai,--no-ai,--fix,--changed,--staged,--exclude,--include,--config,--workers,--no-cache,--clear-cache,--diff`)
- **Languages** 11/11 pluggable via `web-tree-sitter` WASM: JS/TS/TSX/Python/Java/Go/Rust/C/C++/C#/PHP/Kotlin/Swift (`src/core/parser/index.ts:38`)
- **Pipeline** Repository Discovery → File Classification → Language Detection → Parse/AST → Static/Security/Quality/Performance → Dependency/Architecture → AI Reasoning (opt-in, redacted, 15 files max) → Correlation → Health → Fix → Reports
- **Rules** 30+ across `src/core/rules/`: SEC-*, BUG-*, QLT-*, PERF-*, SEC-GEN-* (OWASP), high-confidence only
- **Finding schema** `src/core/findings/types.ts:10` validated, `correlation.ts:8` dedup+boost, severity×confidence separate
- **AI** 6 providers (`openai|anthropic|gemini|deepseek|ollama|openai-compatible` `src/ai/providers/`) 4s timeout, secret redaction (`src/ai/context/redactor.ts`), context engine 20 lines, 7 specialized prompts strict JSON (`src/ai/prompts/index.ts:1`), verification `confirmed|likely|uncertain|false_positive`
- **Fixes** per-line unified diff `src/fixes/generator.ts:13`, syntax validate `tree-sitter hasError`, test-aware `detectTests` (Jest/Vitest/Pytest/Go/Cargo/JUnit), `applyPatchesAndValidate` runs relevant tests + re-scan gate, requires `--yes`
- **Reports** terminal (chalk health+arch), JSON, SARIF 2.1.0, HTML (self-contained), Markdown (`src/reports/`)
- **Health** weighted Security 35% Reliability 30% Maintainability 25% Perf 10% (`src/core/scoring/health.ts:21`), test coverage boost, architecture health
- **Architecture** `src/architecture/graph.ts:1` import extraction per lang, DFS cycles, hotspots, layer violations, summary `Health: 78/100`
- **Performance** workers 8 default, SHA256 `.buglens/cache/cache.json` (`src/core/cache/index.ts:1`), git-aware `--changed/--staged/--diff` (`src/git/changed.ts:1`), AST reuse
- **Tests** 35 tests 10 files (`tests/unit/`), fixtures 13 dirs covering all langs + clean, precision/recall/FPR verified
- **Docs** README, ARCHITECTURE, CONTRIBUTING, SECURITY, docs/CONFIGURATION, docs/AI, .github/workflows/buglens.yml, `buglens init` template extended
- **Exit codes** 0 clean /1 blocking /2 error, CI gating verified

Future: advanced taint data-flow, IDE extensions, dependency vulnerability DB.
