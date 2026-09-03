# AI Reasoning Engine

Privacy-first: AI is **off by default**. Enable via:

```yaml
ai: { enabled: true, provider: openai, model: gpt-4o-mini }
```

Or CLI: `buglens scan . --ai` / `buglens scan --no-ai`.

## Providers

- `openai` — `OPENAI_API_KEY`, default `gpt-4o-mini` — `https://api.openai.com/v1`
- `anthropic` — `ANTHROPIC_API_KEY`, `claude-3-5-sonnet-latest`
- `gemini` — `GEMINI_API_KEY`, `gemini-1.5-flash`
- `deepseek` — `DEEPSEEK_API_KEY`, `deepseek-chat`
- `ollama` — local `http://localhost:11434`, no key, `llama3`
- `openai-compatible` — `baseUrl` + `apiKey`, any OpenAI-compatible endpoint

## Context Engine

Only selected code is sent — never the whole repo. For each finding:

- 20 lines surrounding context
- imports
- file snippet
- secrets redacted via `src/ai/context/redactor.ts` (blocks `.env`, `*.pem`, JWT, AWS keys, etc.)

Shown per scan:

```
AI Analysis: ON  Provider: openai  Files sent: 14
Secrets redacted: 2
```

## Prompts

Specialized in `src/ai/prompts/index.ts`:

- `verification` — is this true positive? `confirmed|likely|uncertain|false_positive`
- `bugDetection`, `security`, `performance`, `architecture`
- `fixGeneration` — safest minimal unified diff
- `explanation` — What/Where/Why/How/Impact/Fix

All outputs validated as strict JSON.

## Fixes

`buglens fix . --dry-run` generates heuristic patches; with AI enabled (`--ai` + key) it uses LLM for more accurate fixes.

Fix pipeline: patch → syntax validation (tree-sitter hasError) → re-scan gate (reject if new critical/high) → require `--yes` to apply.
