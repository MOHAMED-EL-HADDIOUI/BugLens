# Taint Analysis

Model: `SOURCE → TRANSFORM → PROPAGATION → SANITIZER → SINK`

Example:
```
req.query.id → userId → findUser(userId) → UserRepository.findById() → db.query(...)
```

Sanitizer stops propagation (e.g. `validateInteger(id)` → different confidence than direct `db.query()`).
See `src/core/semantic/taint.ts` and `dataflow.ts`. Never executes analyzed code.
