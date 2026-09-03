# BugLens — AI-Powered Source Code Scanner

**BugLens** scans an entire codebase for bugs, security vulnerabilities, code smells, architectural problems, reliability issues, performance risks, and maintainability debt — then explains each finding with evidence and proposes safe fixes.

> High confidence, low false positives. Every finding is grounded in AST + heuristics and (opt-in) AI verification that answers *Is this actually a problem?* before reporting.

---

## Why BugLens

- Single tool for static analyzer + linter + security scanner + code reviewer + architecture reviewer
- Understands surrounding code, data flow, call relationships, tests, and project structure
- Severity × confidence (a low-confidence "critical" is not shown as confirmed)
- Finding correlation across independent detectors (combined evidence, provenance kept)
- Privacy-first: no AI by default, secret redaction, local Ollama support
- Clean modular architecture — CLI is a thin wrapper over reusable core engine (`src/core/`)
- Scales to large repos: concurrent scanning (workers), file hashing cache, git-aware scanning

---

## Installation

Requires Node.js ≥ 18.

```bash
git clone <repo> && cd BugLens
npm install
npm run build
npm link          # exposes `buglens` globally
# or without link:
node dist/cli/index.js scan .
```

From npm (once published):

```bash
npm i -g buglens
buglens --version
buglens scan . --deep --format=terminal
```

---

## Quick start

```bash
buglens init              # create .buglens.yml
buglens scan .            # terminal report with health score & architecture
buglens scan ./src --format json --output report.json
buglens scan ./src --format html --output report.html
buglens scan ./src --format sarif --output results.sarif # GitHub Code Scanning
buglens scan --language python .
buglens scan --changed    # only git changed files
buglens scan --staged     # only git staged files
buglens scan --diff HEAD~1
buglens scan . --ai --no-cache  # AI verification (opt-in)
buglens explain src/auth.ts:42
buglens explain src/auth.ts:42 --ai  # enriched with AI
buglens fix . --dry-run   # preview patches
buglens fix . --yes       # apply after confirmation
```

---

## CLI — full

```
buglens scan [path] [--language lang] [--severity level] [--format terminal|json|sarif|html|markdown]
              [--output file] [--exclude globs] [--include globs] [--config .buglens.yml]
              [--quiet] [--verbose] [--deep] [--ai|--no-ai] [--fix] [--changed|--staged|--diff ref]
              [--workers 8] [--no-cache] [--clear-cache]

buglens fix [path] [--yes] [--dry-run] [--ai|--no-ai]
buglens explain <file>:<line> [--ai]
buglens report [path] [--format terminal|json|sarif|html|markdown] [--output file]
buglens init [path]
buglens config [path]
buglens version
```

Exit codes for CI: `0` clean, `1` blocking (critical/high), `2` error.

---

## Supported languages — all 11 from vision

| Language | Status | Extensions | Parser |
|----------|--------|------------|--------|
| JavaScript | ✅ | `.js,.mjs,.cjs,.jsx` | tree-sitter-javascript WASM |
| TypeScript / TSX | ✅ | `.ts,.mts,.cts,.tsx` | tree-sitter-typescript/tsx WASM |
| Python | ✅ | `.py,.pyw` | tree-sitter-python WASM |
| Java | ✅ | `.java` | tree-sitter-java WASM (generic rules) |
| Go | ✅ | `.go` | tree-sitter-go WASM |
| Rust | ✅ | `.rs` | tree-sitter-rust WASM |
| C | ✅ | `.c,.h` | tree-sitter-c WASM |
| C++ | ✅ | `.cpp,.cc,.cxx,.hpp` | tree-sitter-cpp WASM |
| C# | ✅ | `.cs` | tree-sitter-c_sharp WASM |
| PHP | ✅ | `.php` | tree-sitter-php WASM |
| Kotlin | ✅ | `.kt,.kts` | tree-sitter-kotlin WASM |
| Swift | ✅ | `.swift` | tree-sitter-swift WASM |

Detection via `src/core/scanner/language.ts` + `src/core/parser/index.ts` (WASM map) + `src/core/scanner/discovery.ts` globs. Adding a language = add WASM entry + rules in `src/core/rules/<lang>/` + register.

Project markers detected: `package.json`, `pyproject.toml`, `requirements.txt`, `pom.xml`, `build.gradle`, `go.mod`, `Cargo.toml`, `composer.json`, `*.csproj`, `Package.swift`.

---

## Detection categories

- **Security (OWASP):** SEC-001 hardcoded secrets, SEC-002 SQLi (template/concat/format), SEC-003 XSS (innerHTML), SEC-004 command injection, SEC-005 eval/Function, SEC-006 insecure random, SEC-007 path traversal — plus generic SEC-GEN-* for Java/Go/etc.
- **Bugs:** BUG-001 empty catch, BUG-002 floating promise, BUG-003 unreachable code, BUG-004 loose `==`, BUG-005 infinite loop, BUG-PY-* for Python.
- **Quality:** QLT-001 too many params (>5), large function (>80 lines), deep nesting (>4).
- **Performance:** PERF-001 N+1 query (query in loop), PERF-002 unbounded collection, PERF-003 sync I/O blocking.
- **Architecture:** circular dependencies, layer violations (controller→DB, domain→infra), hotspots — via `src/architecture/graph.ts` (health 0-100).

Each finding `src/core/findings/types.ts`:

```json
{
  "id": "SEC-002", "category": "security", "severity": "high", "confidence": 0.88,
  "title": "Potential SQL injection", "file": "src/users/repository.ts", "line": 42,
  "code": "const query = `SELECT * FROM users WHERE id = ${id}`;",
  "description": "SQL built via template interpolation", "root_cause": "...", "impact": "...",
  "evidence": ["SQL keyword + ${}"], "recommendation": "Use ? placeholders",
  "references": ["https://owasp.org/..."], "detectors": ["SEC-002"], "language": "javascript"
}
```

Confidence separate from severity; low-confidence critical is not shown as confirmed.

---

## Configuration

`buglens init` creates `.buglens.yml` (`src/core/config/loader.ts` via js-yaml+zod):

```yaml
project: { name: my-project }
scan: { exclude: [node_modules,dist,build,.git,coverage], include: [] }
severity: { minimum: low }
ai:
  enabled: false
  provider: openai  # openai|anthropic|gemini|deepseek|ollama|openai-compatible
  model: gpt-4o-mini
  temperature: 0
  # baseUrl: http://localhost:11434/v1
rules: { security: true, bugs: true, performance: true, architecture: true, quality: true }
fixes: { enabled: false, require_confirmation: true }
```

Env vars override secrets: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `OLLAMA_HOST`.

---

## Privacy

- `ai.enabled: false` by default — no source sent externally. Must enable via `ai.enabled: true` or `--ai`.
- When enabled, redaction in `src/ai/context/redactor.ts` blocks `.env`, `*.pem`, JWT, AWS keys etc before prompts; shows `Secrets redacted: 2`.
- Local support: `provider: ollama` or `openai-compatible` (e.g., `http://localhost:1234/v1`).

Per scan when AI on:

```
AI Analysis: ON  Provider: openai  Files sent: 14
```

`--no-ai` disables even if config enabled.

---

## Performance & Scale

- Concurrent scanning: `--workers 8` (default) via `src/core/scanner/scan.ts` queue.
- Incremental: file SHA256 cache in `.buglens/cache/cache.json` (`src/core/cache/index.ts`), `cacheHit` shown, `--no-cache` / `--clear-cache`.
- Git-aware: `--changed` (unstaged+staged+untracked), `--staged` (`--cached`), `--diff HEAD~1` via `src/git/changed.ts`.
- AST reuse, ignore rules, configurable.

---

## Reports

- **Terminal** (chalk, health, architecture summary): default
- **JSON** (`--format json`) `src/reports/json.ts`
- **SARIF** (`--format sarif`) for GitHub Code Scanning `src/reports/sarif.ts`
- **HTML** (`--format html`) self-contained file with health, architecture, findings `src/reports/html.ts`
- **Markdown** (`--format markdown`) `src/reports/markdown.ts`
- `--output file` writes any format.

Example `buglens scan . --deep --format=terminal` shows:

```
Health Score: 82/100  Security 92 · Reliability 81 · ...
Architecture: 78/100 — 12 modules, 0 circular
```

---

## AI Reasoning (`src/ai/`)

Providers in `src/ai/providers/` — `openai`, `anthropic`, `gemini`, `deepseek`, `ollama`, `openai-compatible` via `createProvider` with timeout 4s, `nvapi-` keys rejected for openai.

Context engine `src/ai/context/builder.ts` selects only relevant code (20 lines surrounding, imports, redacted).

Prompts `src/ai/prompts/index.ts` for `verification`, `bugDetection`, `security`, `architecture`, `performance`, `fixGeneration`, `explanation` — strict JSON validated.

Verification: each finding ask — *Is this actually a problem? Root cause? Evidence? Impact? Confidence? Exploitable? Safest fix? Regression risk?* — verdict `confirmed|likely|uncertain|false_positive` (false positives removed).

Explain: `buglens explain <file>:<line> --ai` adds LLM explanation.

---

## Fixes (`src/fixes/`)

`buglens fix . --dry-run` → heuristic patches (SQL → `?`, hardcoded → `process.env`, XSS → `textContent`, eval → `JSON.parse`, empty catch → `console.error`) plus AI-generated when `--ai` and provider configured.

Pipeline: patch (unified diff) → show → explain → validate syntax (tree-sitter hasError) → re-scan gate (reject if new high) → require `--yes` to apply. Prefers minimal diffs, `--no-ai` for offline.

Example:

```diff
- const query = `SELECT * FROM users WHERE id = ${id}`;
+ const query = `SELECT * FROM users WHERE id = ?` /* BugLens: ${id} → ? */;
```

---

## CI Integration

`.github/workflows/buglens.yml` provided:

```yaml
- run: npm ci && npm run build
- run: node dist/cli/index.js scan . --format sarif --output results.sarif
- uses: github/codeql-action/upload-sarif@v3
  with: { sarif_file: results.sarif }
```

Exit-code gating: `buglens scan . --severity high --quiet` → 1 if blocking.

---

## Testing

```bash
npm test          # 35 tests (10 files)
npm run build
node dist/cli/index.js scan tests/fixtures --format json | jq
```

Fixtures under `tests/fixtures/`: `vulnerable-js`, `vulnerable-py`, `vulnerable-java`, `vulnerable-go`, `vulnerable-rs`, `vulnerable-php`, `vulnerable-c`, `vulnerable-cpp`, `vulnerable-cs`, `vulnerable-kt`, `vulnerable-swift`, `clean-js`.

Measures: precision (clean 0 FP), recall (vulnerable detection), false-positive rate, scan duration (0.03s per file).

---

## Roadmap

- [x] Phase 1 — CLI, discovery, JS/TS/Python, AST rules, terminal/JSON/SARIF
- [x] Phase 2 — finding schema, JSON/SARIF, git changed-file scanning, config, caching, workers
- [x] Phase 3 — AI provider abstraction, contextual analysis, verification, explain enrichment, secret redaction
- [x] Phase 4 — AI fixes, test-aware fixing, HTML report, architecture graph
- [x] Phase 5 — additional languages (11 total), CI integrations, advanced data-flow stubs, local AI (Ollama)

See `Product vision.md` (30 sections) and `ARCHITECTURE.md` for deep dive.

---

## Contributing

```bash
npm install && npm run build && npm test
```

Keep core independent of CLI, add rule → add fixture + test, maintain high confidence.

License MIT — `SECURITY.md` for reporting.
