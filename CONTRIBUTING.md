# Contributing

```bash
npm install
npm run build
npm test          # 16 tests
node dist/cli/index.js scan tests/fixtures/vulnerable-js
```

PRs: keep core independent of CLI, add a rule → add a fixture + test, maintain high confidence (precision > recall).
