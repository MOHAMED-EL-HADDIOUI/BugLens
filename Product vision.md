Build a production-grade open-source CLI tool called **BugLens**: an AI-powered source-code scanner that analyzes an entire codebase, detects bugs, security vulnerabilities, code smells, architectural problems, reliability issues, performance problems, and maintainability risks, then explains each finding and proposes safe fixes.

### 1. Product vision

BugLens should behave like an intelligent combination of:

- Static analyzer
- Linter
- Security scanner
- Code-review assistant
- AI debugging assistant
- Architecture reviewer

The key differentiator is that BugLens should not simply report pattern matches. It should understand the surrounding code, data flow, call relationships, configuration, tests, dependencies, and project structure before producing findings.

The tool must prioritize **high-confidence findings** and avoid flooding the developer with false positives.

### 2. CLI

Create a polished CLI with commands such as:

```bash
buglens scan .
buglens scan ./src
buglens scan --changed
buglens scan --staged
buglens scan --deep
buglens fix .
buglens explain <file>:<line>
buglens report
buglens init
buglens config
buglens version
```

Support options:

```bash
--path
--language
--severity
--format
--output
--json
--sarif
--html
--quiet
--verbose
--deep
--ai
--no-ai
--fix
--changed
--staged
--exclude
--include
--config
```

Example:

```bash
buglens scan . --deep --format=terminal
```

### 3. Languages

Design the architecture so language analyzers are pluggable.

Initially support:

- JavaScript
- TypeScript
- Python
- Java
- Go
- Rust
- C/C++
- C#
- PHP
- Kotlin
- Swift

Detect the project automatically using files such as:

```text
package.json
pyproject.toml
requirements.txt
pom.xml
build.gradle
go.mod
Cargo.toml
*.csproj
composer.json
Package.swift
```

The architecture must make adding new languages easy.

### 4. Analysis pipeline

Implement a multi-stage pipeline:

```text
Repository Discovery
        ↓
File Classification
        ↓
Language Detection
        ↓
Parsing / AST
        ↓
Static Analysis
        ↓
Data-flow Analysis
        ↓
Dependency Analysis
        ↓
Test Analysis
        ↓
Security Analysis
        ↓
Architecture Analysis
        ↓
AI Reasoning
        ↓
Finding Correlation
        ↓
Severity / Confidence Scoring
        ↓
Fix Generation
        ↓
Report Generation
```

Do not send the entire repository blindly to the LLM.

Create a context engine that selects only relevant code.

### 5. Static analysis

Detect issues including:

#### Bugs

- Null/undefined dereferences
- Impossible conditions
- Unreachable code
- Incorrect comparisons
- Incorrect boolean logic
- Off-by-one errors
- Resource leaks
- Race-condition candidates
- Missing error handling
- Incorrect async/await usage
- Promise handling problems
- Exception swallowing
- Incorrect return values
- Type inconsistencies
- Dead code
- Infinite-loop candidates

#### Security

Detect vulnerabilities such as:

- SQL injection
- Command injection
- XSS
- Path traversal
- SSRF
- Unsafe deserialization
- Hardcoded credentials
- Exposed API keys
- Weak cryptography
- Insecure random generation
- Authentication flaws
- Authorization flaws
- JWT mistakes
- Sensitive information leakage
- Unsafe file operations
- Dangerous shell execution
- Dependency vulnerabilities

Use established security standards such as OWASP terminology where appropriate.

### 6. Code quality

Detect:

- Excessive complexity
- Very large functions
- Very large classes
- Duplicate code
- Poor naming
- Deep nesting
- Excessive coupling
- Circular dependencies
- God classes
- Excessive parameters
- Missing abstractions
- Fragile code
- Poor separation of concerns
- SOLID violations where confidently identifiable
- Maintainability problems

### 7. Performance

Identify likely:

- N+1 queries
- Unnecessary database calls
- Expensive loops
- Repeated computation
- Memory-heavy operations
- Unbounded collections
- Blocking operations
- Inefficient async patterns
- Excessive network calls
- Missing caching opportunities

Do not report performance issues unless there is sufficient evidence.

### 8. Architecture analysis

Build a repository dependency graph.

Analyze:

```text
modules
packages
services
imports
exports
APIs
database layers
controllers
services
repositories
components
utilities
```

Detect:

- Circular dependencies
- Layer violations
- Tight coupling
- Incorrect dependency direction
- Infrastructure leaking into domain logic
- UI/business logic mixing
- API/database coupling
- Architectural hotspots

Generate an architectural summary such as:

```text
Architecture Health: 78/100

Strong:
✓ Clear service boundaries
✓ Good dependency direction

Problems:
⚠ 3 circular dependencies
⚠ Authentication logic duplicated in 4 modules
⚠ Database access from controller layer

Highest-risk module:
src/payment/
```

### 9. AI reasoning engine

Implement an abstraction layer for multiple AI providers.

Support providers such as:

```text
OpenAI
Anthropic
Gemini
DeepSeek
Ollama
OpenAI-compatible APIs
```

The provider should be configurable.

Example:

```yaml
ai:
  provider: openai
  model: ...
```

Also support local models through Ollama or an OpenAI-compatible endpoint.

The AI must receive structured context rather than arbitrary repository dumps.

For every finding, ask the model to determine:

1. Is this actually a problem?
2. What is the root cause?
3. What evidence supports it?
4. What is the impact?
5. How confident are we?
6. Is the issue exploitable?
7. What is the safest fix?
8. Could the proposed fix introduce a regression?

### 10. Finding format

Every finding must have a structured representation:

```json
{
  "id": "BUG-001",
  "category": "security",
  "severity": "high",
  "confidence": 0.96,
  "title": "Potential SQL injection",
  "file": "src/users/repository.ts",
  "line": 42,
  "code": "...",
  "description": "...",
  "root_cause": "...",
  "impact": "...",
  "evidence": [],
  "recommendation": "...",
  "fix": "...",
  "references": [],
  "detectors": []
}
```

Severity levels:

```text
critical
high
medium
low
info
```

Also distinguish:

```text
severity
confidence
```

A low-confidence critical-looking pattern should not be presented like a confirmed vulnerability.

### 11. Smart deduplication

Multiple analyzers may detect the same problem.

Build a finding-correlation engine that:

- Groups duplicate findings
- Combines evidence
- Increases confidence when independent detectors agree
- Keeps detector provenance
- Prevents repeated AI findings

Example:

```text
Static Analyzer ──┐
                   ├──> Finding Correlator ──> Final Finding
Security Analyzer ─┤
                   │
AI Analyzer ───────┘
```

### 12. AI-generated fixes

Implement safe automated fixing.

Command:

```bash
buglens fix .
```

Before modifying anything:

- Create a patch
- Show the proposed changes
- Explain the change
- Validate syntax
- Run relevant tests
- Run the scanner again
- Reject the patch if new high-severity issues appear

Prefer generating unified diffs:

```diff
--- a/src/auth.ts
+++ b/src/auth.ts
@@
- const query = `SELECT * FROM users WHERE id = ${id}`;
+ const query = `SELECT * FROM users WHERE id = ?`;
```

Never silently modify user code.

Require explicit confirmation for fixes unless the user passes:

```bash
--yes
```

### 13. Test-aware analysis

Detect available tests:

```text
Jest
Vitest
Pytest
JUnit
Go test
Cargo test
.NET test
```

Use tests as additional context.

When fixing a problem:

1. Identify affected code
2. Identify relevant tests
3. Generate or update a test when appropriate
4. Apply patch
5. Run the relevant test
6. Run static analysis again

### 14. Git integration

Support:

```bash
buglens scan --changed
buglens scan --staged
buglens scan --diff HEAD~1
```

Only analyze changed files when requested.

Integrate with GitHub/GitLab workflows.

Generate SARIF for GitHub Code Scanning:

```bash
buglens scan . --format sarif
```

### 15. Reports

Terminal report:

```text
BugLens
────────────────────────────────────────

Repository: my-project
Files scanned: 248
Languages: TypeScript, Python

Health Score: 82/100

Findings
────────────────────────────────────────

CRITICAL  1
HIGH      4
MEDIUM    13
LOW       8

CRITICAL

[SEC-001] Hardcoded secret
src/config/auth.ts:18

Confidence: 99%

A production API credential appears to be hardcoded.

Impact:
An attacker with repository access could obtain
access to the external service.

Suggested fix:
Move the credential to an environment variable.

────────────────────────────────────────
```

Also generate:

```text
JSON
SARIF
Markdown
HTML
```

### 16. Health score

Create a transparent score:

```text
Bug risk
Security
Reliability
Maintainability
Performance
Architecture
Test coverage
```

Do not make the score arbitrary. Document the weighting system and allow configuration.

Example:

```text
Security       92
Reliability    81
Maintainability 74
Performance    88
Architecture   79

Overall: 83
```

### 17. Configuration

Support:

```text
.buglens.yml
```

Example:

```yaml
project:
  name: my-project

scan:
  exclude:
    - node_modules
    - dist
    - build
    - .git
    - coverage

severity:
  minimum: low

ai:
  enabled: true
  provider: openai
  model: ...
  temperature: 0

rules:
  security: true
  bugs: true
  performance: true
  architecture: true
  quality: true

fixes:
  enabled: true
  require_confirmation: true
```

### 18. Privacy

The tool must be privacy-conscious.

Never send source code to an external AI provider without explicitly enabling AI analysis.

Support:

```bash
buglens scan --no-ai
```

Provide local AI support through Ollama/OpenAI-compatible local endpoints.

Clearly display:

```text
AI Analysis: ON
Provider: OpenAI
Files sent for analysis: 14
```

Do not send secrets, `.env` contents, private keys, certificates, or credentials to the AI provider.

Implement secret redaction before AI requests.

### 19. Performance

The tool must scale to large repositories.

Implement:

- Concurrent scanning
- Incremental analysis
- File hashing
- Cache
- AST reuse
- Git-aware scanning
- Ignore rules
- Configurable worker count

Example:

```bash
buglens scan . --workers 8
```

Do not repeatedly analyze unchanged files.

### 20. Architecture

Use a clean modular architecture.

Suggested structure:

```text
buglens/
├── cli/
├── core/
│   ├── scanner/
│   ├── parser/
│   ├── rules/
│   ├── findings/
│   ├── correlation/
│   ├── scoring/
│   └── cache/
├── languages/
│   ├── javascript/
│   ├── typescript/
│   ├── python/
│   ├── java/
│   └── ...
├── security/
├── architecture/
├── ai/
│   ├── providers/
│   ├── context/
│   ├── prompts/
│   └── reasoning/
├── fixes/
├── git/
├── reports/
│   ├── terminal/
│   ├── json/
│   ├── sarif/
│   ├── markdown/
│   └── html/
└── tests/
```

Keep the core analyzer independent from the CLI so it can later be reused as a library/server.

### 21. Technology choice

Choose a technology appropriate for a fast cross-platform developer CLI.

Prefer:

- Rust for the core CLI/analyzer when practical
- or TypeScript/Node.js if it significantly accelerates development

The architecture should be:

```text
CLI
 ↓
Core Engine
 ↓
Language Analyzers
 ↓
Rules
 ↓
AI Engine
 ↓
Reporters
```

Keep external dependencies justified and minimal.

### 22. Developer experience

The command:

```bash
buglens scan .
```

must feel polished.

Provide:

- Colored terminal output
- Progress indicators
- Clear error messages
- Human-readable findings
- Source snippets
- Links to documentation
- Exit codes suitable for CI

CI behavior:

```text
0 = no blocking findings
1 = findings above configured threshold
2 = scanner/configuration error
```

### 23. Testing

Build extensive tests for:

- CLI
- parsers
- detectors
- security rules
- finding correlation
- AI context generation
- prompt handling
- fixes
- configuration
- Git integration
- reporting
- caching
- multi-language support

Create intentionally vulnerable sample repositories to test detection accuracy.

Measure:

```text
precision
recall
false-positive rate
scan duration
```

### 24. AI prompt engineering

Create specialized prompts for:

```text
bug detection
security analysis
architecture analysis
performance analysis
code quality review
fix generation
finding verification
```

The AI should return strict JSON matching the finding schema.

Never trust arbitrary AI output. Validate the output against a schema.

### 25. Explainability

Every finding should answer:

```text
What is wrong?
Where is it?
Why is it wrong?
How do we know?
What could happen?
How do I fix it?
```

Avoid vague AI statements such as:

> "This code might be problematic."

Require concrete evidence.

### 26. False-positive control

This is extremely important.

Use a confidence threshold.

Combine:

```text
AST evidence
type information
control-flow evidence
data-flow evidence
dependency information
tests
AI reasoning
```

The AI should be allowed to mark a finding as:

```text
confirmed
likely
uncertain
false_positive
```

Only display uncertain findings separately.

### 27. Security of the scanner

Treat scanned repositories as untrusted input.

The scanner must not:

- execute arbitrary project code by default
- run package install scripts automatically
- execute shell commands from analyzed code
- expose secrets
- execute generated fixes without confirmation

Sandbox dangerous operations whenever possible.

### 28. Documentation

Create:

```text
README.md
ARCHITECTURE.md
CONTRIBUTING.md
SECURITY.md
docs/
```

README should include:

- Why BugLens exists
- Installation
- Quick start
- CLI examples
- Supported languages
- Detection categories
- AI configuration
- Privacy
- CI integration
- Examples
- Roadmap

### 29. Initial MVP

Do not attempt every feature simultaneously.

Build the MVP in this order:

Phase 1:
- CLI
- Repository discovery
- JavaScript/TypeScript support
- Python support
- AST analysis
- Basic bug/security rules
- Terminal output

Phase 2:
- Finding schema
- JSON/SARIF
- Git changed-file scanning
- Config file
- Caching

Phase 3:
- AI provider abstraction
- AI contextual analysis
- Finding verification
- Explanation generation

Phase 4:
- AI-powered fixes
- Test-aware fixing
- HTML reports
- Architecture graph

Phase 5:
- Additional languages
- CI integrations
- Advanced data-flow
- Local AI
- IDE/editor integrations

### 30. Final implementation requirements

Before declaring the project complete:

1. Build the actual working CLI.
2. Do not create a mock/demo implementation.
3. Every major command must work end-to-end.
4. Add automated tests.
5. Add sample vulnerable repositories.
6. Test with real repositories.
7. Verify that findings include accurate file/line information.
8. Verify that AI output follows the schema.
9. Verify that generated fixes produce valid patches.
10. Verify that the project can run without AI.
11. Verify that secrets are redacted.
12. Verify CI exit codes.
13. Provide installation instructions.
14. Provide example output.
15. Keep the code modular and production-ready.

At the end, provide:

```text
1. Complete project structure
2. Technology choices and rationale
3. Installation commands
4. Usage examples
5. Configuration example
6. Example scan output
7. Example AI finding
8. Example generated patch
9. Test results
10. Known limitations
11. Roadmap
```

The result should feel like a serious developer tool that could eventually compete with tools such as Semgrep, SonarQube, Snyk, ESLint, and AI code-review assistants, while differentiating itself through **context-aware AI reasoning, finding verification, and safe automated fixes**.