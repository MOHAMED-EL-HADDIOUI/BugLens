# Security

Report vulnerabilities privately via GitHub Security Advisories.

- Scanner treats repositories as untrusted input: never executes project code, never runs install scripts.
- Secrets are never sent to AI providers (Phase 1 has no AI; Phase 3 will redact).
- Fixes are diff-only until `--yes` is passed.
