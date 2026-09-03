# Semantic Analysis (V2)

Repository-aware layer built on Tree-sitter AST. Additive to existing rules; never replaces them.

## Architecture

```
Repository → AST → Symbols → Calls → Dataflow → Correlation → AI → Fix
```

Modules in `src/core/semantic/`:
- `symbols.ts` — functions, methods, classes, vars, imports, routes/controllers/services/repositories, sinks/sources
- `scope.ts`, `references.ts` — definition→references (high-confidence, unresolved tracked)
- `callgraph.ts` — caller→callee with confidence, unresolved/dynamic supported
- `taint.ts` — sources, sinks, sanitizers (language-specific where needed)
- `dataflow.ts` — SOURCE→PROPAGATION→SANITIZER→SINK intra-file + cross-file heuristic
- `paths.ts`, `semantic-cache.ts`, `index.ts`

## Confidence model (transparent, clamped 0.0→1.0)

```
+0.20 exact source
+0.20 resolved propagation
+0.20 known sink
+0.15 complete call chain
+0.15 no sanitizer
+0.10 AI confirmation
```

AI never sets confidence arbitrarily; `semanticConfidence()` computes it.

## Supported models

Sources: `req.query/params/body`, `request.args/form/GET/POST`, `process.env`, `os.environ`, `readFile`, `fetch/axios`.
Sinks: SQL (`db.query`, `execute`), shell (`exec`, `spawn`), HTML (`innerHTML`, `dangerouslySetInnerHTML`), path (`sendFile`, `readFile`), SSRF (`fetch`, `axios`, `http.Client`), eval, logging.
Sanitizers: parameterized (`?`, `$1`), `DOMPurify`, `path.normalize`, allowlist, `encodeURIComponent`, schema (`Joi`, `zod`).

## Limitations (honest)

- Dynamic dispatch may produce unresolved calls.
- Reflection may reduce confidence.
- Highly dynamic languages may have partial resolution.
- Not compiler-level; prefers high-confidence resolution.
