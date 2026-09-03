import { readFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import yaml from "js-yaml";
import { z } from "zod";

const ConfigSchema = z.object({
  project: z.object({ name: z.string().optional() }).optional(),
  scan: z.object({
    exclude: z.array(z.string()).optional(),
    include: z.array(z.string()).optional(),
  }).optional(),
  severity: z.object({ minimum: z.enum(["critical","high","medium","low","info"]).optional() }).optional(),
  ai: z.object({
    enabled: z.boolean().optional(),
    provider: z.string().optional(),
    model: z.string().optional(),
    temperature: z.number().optional(),
    baseUrl: z.string().optional(),
    apiKey: z.string().optional(),
  }).optional(),
  rules: z.object({
    security: z.boolean().optional(),
    bugs: z.boolean().optional(),
    performance: z.boolean().optional(),
    architecture: z.boolean().optional(),
    quality: z.boolean().optional(),
  }).optional(),
  fixes: z.object({
    enabled: z.boolean().optional(),
    require_confirmation: z.boolean().optional(),
  }).optional(),
});

export type BugLensConfig = z.infer<typeof ConfigSchema> & {
  _path?: string;
};

const DEFAULT_CONFIG: BugLensConfig = {
  scan: { exclude: ["node_modules","dist","build",".git","coverage"], include: [] },
  severity: { minimum: "low" },
  ai: {
    enabled: false,
    provider: "anthropic",
    model: "z-ai/glm-5.3-free",
    baseUrl: "https://api.tokenrouter.com",
    temperature: 0,
  },
  rules: { security: true, bugs: true, performance: true, architecture: true, quality: true },
};

export function loadConfig(root: string, explicitPath?: string): BugLensConfig {
  const candidates = explicitPath ? [resolve(explicitPath)] : [
    join(root, ".buglens.yml"),
    join(root, ".buglens.yaml"),
    join(root, "buglens.config.yml"),
  ];
  for (const p of candidates) {
    if (!existsSync(p)) continue;
    try {
      const raw = readFileSync(p, "utf8");
      const parsed = yaml.load(raw);
      const cfg = ConfigSchema.parse(parsed ?? {});
      return { ...DEFAULT_CONFIG, ...cfg, scan: { ...DEFAULT_CONFIG.scan, ...cfg.scan }, severity: { ...DEFAULT_CONFIG.severity, ...cfg.severity }, ai: { ...DEFAULT_CONFIG.ai, ...cfg.ai }, rules: { ...DEFAULT_CONFIG.rules, ...cfg.rules }, _path: p };
    } catch (e) {
      console.error(`[buglens] Failed to parse config at ${p}:`, e);
      return DEFAULT_CONFIG;
    }
  }
  return DEFAULT_CONFIG;
}
