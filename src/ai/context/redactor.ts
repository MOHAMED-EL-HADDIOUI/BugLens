// Secret redaction before AI requests — never send credentials.

const SECRET_PATTERNS: RegExp[] = [
  /AKIA[0-9A-Z]{16}/g,
  /ghp_[A-Za-z0-9]{36,}/g,
  /sk_(live|test)_[A-Za-z0-9]{16,}/g,
  /(?:api[_-]?key|password|secret|token)\s*[:=]\s*['"][^'"]{8,}['"]/gi,
  /-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]*?-----END.*?-----/g,
  /eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}/g, // JWT
];

export function redactSecrets(text: string): { redacted: string; count: number } {
  let count = 0;
  let out = text;
  for (const re of SECRET_PATTERNS) {
    const matches = out.match(re);
    if (matches) count += matches.length;
    out = out.replace(re, "[REDACTED_SECRET]");
  }
  // also redact .env-like lines
  out = out.replace(/^\s*(?:API_KEY|SECRET|PASSWORD|TOKEN|AWS_.*)\s*=.*$/gm, (m) => {
    count++;
    return m.split("=")[0] + "=[REDACTED]";
  });
  return { redacted: out, count };
}

export function shouldBlockFile(relPath: string): boolean {
  const low = relPath.toLowerCase();
  return (
    low.includes(".env") ||
    low.endsWith(".pem") ||
    low.endsWith(".key") ||
    low.endsWith(".p12") ||
    low.endsWith(".pfx") ||
    low.includes("credentials") ||
    low.includes("secrets")
  );
}
