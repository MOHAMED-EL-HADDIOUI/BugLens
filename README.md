<p align="center">  
  <img width="150" height="150" alt="logo" src="https://github.com/user-attachments/assets/758a98b3-62f3-4a3d-8640-acea00c79a27" />
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="BugLens logo">
  <defs>
    <linearGradient id="brand" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#6C5CE7"/>
      <stop offset="100%" stop-color="#00CEC9"/>
    </linearGradient>
    <linearGradient id="brandSoft" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#6C5CE7" stop-opacity="0.25"/>
      <stop offset="100%" stop-color="#00CEC9" stop-opacity="0.25"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="496" height="496" rx="112" fill="#0B0F14"/>
  <rect x="8" y="8" width="496" height="496" rx="112" fill="none" stroke="url(#brand)" stroke-width="6" opacity="0.6"/>
  <!-- lens -->
  <circle cx="226" cy="216" r="128" fill="url(#brandSoft)"/>
  <circle cx="226" cy="216" r="128" fill="none" stroke="url(#brand)" stroke-width="34"/>
  <circle cx="226" cy="216" r="104" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.25"/>
  <!-- bug body -->
  <ellipse cx="226" cy="228" rx="42" ry="58" fill="url(#brand)"/>
  <line x1="226" y1="176" x2="226" y2="282" stroke="#0B0F14" stroke-width="6" stroke-linecap="round"/>
  <!-- bug head -->
  <circle cx="226" cy="152" r="24" fill="#0B0F14" stroke="url(#brand)" stroke-width="8"/>
  <!-- antennae -->
  <line x1="214" y1="132" x2="198" y2="106" stroke="url(#brand)" stroke-width="8" stroke-linecap="round"/>
  <line x1="238" y1="132" x2="254" y2="106" stroke="url(#brand)" stroke-width="8" stroke-linecap="round"/>
  <!-- legs -->
  <line x1="186" y1="200" x2="148" y2="182" stroke="url(#brand)" stroke-width="10" stroke-linecap="round"/>
  <line x1="184" y1="232" x2="142" y2="232" stroke="url(#brand)" stroke-width="10" stroke-linecap="round"/>
  <line x1="186" y1="262" x2="150" y2="284" stroke="url(#brand)" stroke-width="10" stroke-linecap="round"/>
  <line x1="266" y1="200" x2="304" y2="182" stroke="url(#brand)" stroke-width="10" stroke-linecap="round"/>
  <line x1="268" y1="232" x2="310" y2="232" stroke="url(#brand)" stroke-width="10" stroke-linecap="round"/>
  <line x1="266" y1="262" x2="302" y2="284" stroke="url(#brand)" stroke-width="10" stroke-linecap="round"/>
  <!-- handle -->
  <line x1="312" y1="302" x2="404" y2="394" stroke="url(#brand)" stroke-width="42" stroke-linecap="round"/>
  <!-- spark -->
  <circle cx="392" cy="112" r="10" fill="#00CEC9"/>
  <circle cx="420" cy="148" r="6" fill="#6C5CE7"/>
</svg>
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
