# Baselines & Regression Gates

Store: `.buglens/baseline.json` — fingerprints only, never source code or secrets.

Commands:
```
buglens baseline create
buglens baseline show
buglens baseline update
buglens baseline clear
buglens scan . --baseline
buglens scan . --fail-on-new
```

Fingerprint: `SHA-256(id|category|source+sink+chain)` or fallback `file|code|detectors`. Line changes do not create new findings if semantic same.

CI: `--fail-on-new` exits 1 only on new high/critical; legacy issues don't fail.
