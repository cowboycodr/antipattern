import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import yaml from "js-yaml";
import { z } from "zod";
import type { AntipatternConfig } from "./types.js";

const configSchema = z
  .object({
    mode: z
      .enum(["comment-only", "label-suggest", "label-apply", "check-only", "strict"])
      .default("comment-only"),
    minScoreForPass: z.number().min(0).max(100).default(70),
    allowUnsafeExecution: z.boolean().default(false),
    codex: z
      .object({
        enabled: z.boolean().default(false),
        mode: z.enum(["never", "threshold", "manual", "always"]).default("never"),
        thresholdBelow: z.number().min(0).max(100).default(65),
        promptFile: z.string().default(".github/codex/prompts/antipattern-codex-review.md"),
      })
      .default({}),
    labels: z
      .object({
        suggestOnly: z.boolean().default(true),
        needsRepro: z.string().default("needs-repro"),
        needsTests: z.string().default("needs-tests"),
        needsMaintainerTriage: z.string().default("needs-maintainer-triage"),
        possibleSpam: z.string().default("possible-spam"),
        securityNeedsPoC: z.string().default("security-needs-poc"),
      })
      .default({}),
    issueTemplates: z
      .object({
        requireReproduction: z.boolean().default(true),
        requireExpectedActual: z.boolean().default(true),
        requireEnvironment: z.boolean().default(true),
      })
      .default({}),
    pullRequests: z
      .object({
        requireLinkedIssue: z.boolean().default(false),
        requireTestsForSourceChanges: z.boolean().default(true),
        maxFilesChangedBeforeWarning: z.number().int().positive().default(20),
        maxLinesChangedBeforeWarning: z.number().int().positive().default(800),
        riskyPaths: z
          .array(z.string())
          .default([
            ".github/workflows/**",
            "**/auth/**",
            "**/security/**",
            "**/crypto/**",
            "**/permissions/**",
            "**/secrets/**",
            "**/migrations/**",
            "package-lock.json",
            "pnpm-lock.yaml",
            "yarn.lock",
            "Cargo.lock",
            "go.sum",
          ]),
      })
      .default({}),
    securityReports: z
      .object({
        requirePoC: z.boolean().default(true),
        requireImpact: z.boolean().default(true),
        requireScope: z.boolean().default(true),
        requireAffectedVersions: z.boolean().default(true),
        requireRemediationSuggestion: z.boolean().default(false),
        highSeverityWords: z
          .array(z.string())
          .default([
            "critical",
            "rce",
            "remote code execution",
            "privilege escalation",
            "authentication bypass",
            "data corruption",
            "data leak",
          ]),
      })
      .default({}),
    aiPolicy: z
      .object({
        requireDisclosureIfRepoPolicyExists: z.boolean().default(true),
        policyFiles: z
          .array(z.string())
          .default(["CONTRIBUTING.md", "SECURITY.md", "GOVERNANCE.md", ".github/CONTRIBUTING.md"]),
        disclosurePhrases: z
          .array(z.string())
          .default(["AI-assisted", "LLM", "ChatGPT", "Codex", "Claude", "Copilot"]),
      })
      .default({}),
    privacy: z
      .object({
        storeReports: z.boolean().default(false),
        redactSecrets: z.boolean().default(true),
      })
      .default({}),
    output: z
      .object({
        maxCommentLength: z.number().int().positive().default(6000),
        includeRawScoreBreakdown: z.boolean().default(true),
      })
      .default({}),
  })
  .default({});

export const DEFAULT_CONFIG: AntipatternConfig = configSchema.parse({});

export function parseConfig(value: unknown): AntipatternConfig {
  return configSchema.parse(value);
}

export function findConfigPath(repoPath: string, explicitPath?: string): string | undefined {
  if (explicitPath) {
    const resolved = resolve(repoPath, explicitPath);
    return existsSync(resolved) ? resolved : undefined;
  }

  for (const candidate of [".antipattern.yml", "antipattern.config.json"]) {
    const fullPath = join(repoPath, candidate);
    if (existsSync(fullPath)) return fullPath;
  }

  return undefined;
}

export function loadConfig(repoPath?: string, explicitPath?: string): AntipatternConfig {
  const root = repoPath ?? process.cwd();
  const configPath = findConfigPath(root, explicitPath);
  if (!configPath) return DEFAULT_CONFIG;

  const raw = readFileSync(configPath, "utf8");
  const parsed = configPath.endsWith(".json") ? JSON.parse(raw) : yaml.load(raw);
  return parseConfig(parsed ?? {});
}
