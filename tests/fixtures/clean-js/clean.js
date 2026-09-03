// Clean file should produce minimal findings
import { randomBytes } from "node:crypto";

export function getUserSafe(db, id) {
  const query = "SELECT * FROM users WHERE id = ?";
  return db.query(query, [id]);
}

export function renderSafe(el, text) {
  el.textContent = text;
}

export function token() {
  return randomBytes(32).toString("hex");
}

export function readSafe(base, name) {
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, "");
  const path = base + "/" + safe;
  return path;
}

export function small(a, b) {
  return a + b;
}
