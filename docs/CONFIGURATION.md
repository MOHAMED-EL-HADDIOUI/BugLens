# Configuration

`buglens init` creates `.buglens.yml`:

```yaml
project: { name: my-project }
scan: { exclude: [node_modules,dist,build,.git,coverage], include: [] }
severity: { minimum: low }
ai:
  enabled: false
  provider: openai # openai|anthropic|gemini|deepseek|ollama|openai-compatible
  model: gpt-4o-mini
  temperature: 0
  # baseUrl: http://localhost:11434/v1
  # apiKey: ${OPENAI_API_KEY}
rules: { security: true, bugs: true, performance: true, architecture: true, quality: true }
fixes: { enabled: false, require_confirmation: true }
```

Env vars take precedence for secrets: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `OLLAMA_HOST`.

`--config` overrides path, CLI flags override file.
