<p align="center">
  <img src="assets/logo.svg" width="160" alt="BugLens logo" />
</p>

<h1 align="center">BugLens</h1>

<p align="center">
  <strong>AI-powered code intelligence for modern codebases</strong><br/>
  <code>Detect → Verify → Fix → Validate</code>
</p>

<p align="center">
  <a href="https://github.com/MOHAMED-EL-HADDIOUI/BugLens/actions"><img src="https://img.shields.io/github/actions/workflow/status/MOHAMED-EL-HADDIOUI/BugLens/buglens.yml?label=BugLens&style=flat-square&color=6C5CE7" alt="CI" /></a>
  <img src="https://img.shields.io/badge/tests-94%20passed-00B894?style=flat-square" alt="tests" />
  <img src="https://img.shields.io/badge/node-%3E%3D18-0984E3?style=flat-square" alt="node" />
  <img src="https://img.shields.io/badge/license-MIT-636E72?style=flat-square" alt="license" />
  <img src="https://img.shields.io/badge/languages-11-00CEC9?style=flat-square" alt="languages" />
</p>

<p align="center">
  Static analysis <b>·</b> Security scanning <b>·</b> Semantic taint analysis <b>·</b> AI verification <b>·</b> Safe auto-fixes
</p>

---

**BugLens** scans an entire codebase for bugs, security vulnerabilities, code smells, architectural problems, reliability issues, performance risks, and maintainability debt — then explains each finding with evidence and proposes safe fixes.

> 🎯 High confidence, low false positives. Every finding is grounded in AST + heuristics + semantic data-flow and (opt-in) AI verification that answers *“Is this actually a problem?”* before reporting.

---

## ✨ Why BugLens

| | |
|---|---|
| 🔍 | **All-in-one** — static analyzer, linter, security scanner, code reviewer, and architecture reviewer in a single CLI |
| 🧠 | **Semantic engine** — tracks `SOURCE → variable → function → service → SINK` across files, not just pattern matching |
| ✅ | **Verified findings** — severity × confidence scoring, finding correlation, AI verdicts (`confirmed / likely / uncertain / false_positive`) |
| 🔒 | **Privacy-first** — no AI by default, secret redaction, local Ollama support |
| 🩹 | **Safe fixes** — unified diffs, syntax validation, test runs, re-scan regression gate, `--yes` required to apply |
| ⚡ | **Fast & scalable** — concurrent workers, file-hash cache, git-aware scanning, incremental semantic graph |

---

## 🌍 Supported languages

| Language | Extensions | Engine |
|----------|------------|--------|
| JavaScript | `.js .mjs .cjs .jsx` | tree-sitter WASM |
| TypeScript / TSX | `.ts .mts .cts .tsx` | tree-sitter WASM |
| Python | `.py .pyw` | tree-sitter WASM |
| Java · Go · Rust | `.java` `.go` `.rs` | tree-sitter WASM + generic rules |
| C · C++ · C# | `.c .h` `.cpp` `.cs` | tree-sitter WASM + generic rules |
| PHP · Kotlin · Swift | `.php` `.kt` `.swift` | tree-sitter WASM + generic rules |

Auto-detected via `package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, `pom.xml`, `composer.json`, `Package.swift`…

---

## 🚀 Quick start

```bash
git clone https://github.com/MOHAMED-EL-HADDIOUI/BugLens.git && cd BugLens
npm install
npm run build
npm link          # exposes `buglens` globally

buglens scan .            # analyze current project
buglens scan . --deep     # deep + semantic analysis
buglens scan . --ai       # with AI verification (opt-in)
```

---

## 🖥️ CLI commands

```
buglens scan [path] [--severity low] [--language python] [--format terminal|json|sarif|html|markdown]
                     [--changed|--staged|--diff HEAD~1] [--semantic|--no-semantic]
                     [--ai|--no-ai] [--fix] [--workers 8] [--quiet] [--verbose]
buglens flow <file>:<line>      # data-flow path: SOURCE → … → SINK
buglens graph [--calls]         # call graph & semantic architecture
buglens fix [path] --dry-run    # preview safe patches (use --yes to apply)
buglens explain <file>:<line>   # what / where / why / evidence / fix
buglens baseline create|show    # regression baselines (fingerprints only)
buglens scan . --fail-on-new    # CI gate: fail only on NEW high/critical
buglens findings | history | compare | report | init | config | doctor | version
buglens s .    # aliases: s=scan · f=fix · d=doctor
```

Exit codes for CI: `0` clean · `1` blocking findings · `2` error.

---

## 🧠 Semantic analysis (V2)

Repository-aware taint tracking — `req.query.id → userId → findUser() → UserRepository → db.query()`:

```bash
buglens scan . --semantic
buglens flow src/users/repository.ts:42
buglens graph --calls
```

Sources (web input, env, files, network) → propagation → sanitizers (parameterized queries, DOMPurify, allowlists) → sinks (SQL, shell, HTML, path, SSRF, eval, logging). Confidence is transparent (`+0.20 source … +0.10 AI`, clamped `0→1`). See [`docs/SEMANTIC_ANALYSIS.md`](docs/SEMANTIC_ANALYSIS.md).

---

## 🤖 AI providers

```yaml
ai:
  enabled: false            # off by default — enable with --ai
  provider: anthropic       # openai | anthropic | gemini | deepseek | ollama | openai-compatible
  model: z-ai/glm-5.3-free
```

Local models via Ollama / OpenAI-compatible endpoints. Secrets are redacted before any prompt. See [`docs/AI.md`](docs/AI.md).

---

## 🛡️ Detection categories

- **Security (OWASP)** — hardcoded secrets, SQL/command injection, XSS, path traversal, SSRF, eval, weak crypto, secret leaks (`SEC-*`)
- **Bugs** — empty catch, floating promises, unreachable code, loose `==`, infinite loops (`BUG-*`)
- **Quality** — too many params, large functions, deep nesting (`QLT-*`)
- **Performance** — N+1 queries, unbounded collections, blocking I/O (`PERF-*`)
- **Architecture** — circular dependencies, layer violations, hotspots

Each finding carries `severity × confidence`, evidence, and detector provenance — see [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## 📊 Reports & CI

```bash
buglens scan . --format sarif --output results.sarif   # GitHub Code Scanning
buglens scan . --format html --output report.html
```

Ready-made workflow: [`.github/workflows/buglens.yml`](.github/workflows/buglens.yml). Combine with baselines for new-findings-only gates:

```bash
buglens baseline create
buglens scan . --fail-on-new
```

---

## 🔒 Privacy

- `ai.enabled: false` by default — nothing leaves your machine unless you pass `--ai`
- Secret redaction + `.env`/`*.pem` blocking before AI prompts
- Baselines and history store **fingerprints and metadata only** — never source code

---

## 🧪 Development

```bash
npm install && npm run build && npm test   # 94 tests, 13 files
node dist/cli/index.js scan "D:\Projects\My Projects\DataPilot AI"
```

Keep the core (`src/core/`) independent of the CLI, add a rule → add a fixture + test, precision over recall. See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`Product vision.md`](Product%20vision.md).

---

## 📄 License

MIT — see [`LICENSE`](LICENSE). Report vulnerabilities privately, see [`SECURITY.md`](SECURITY.md).
