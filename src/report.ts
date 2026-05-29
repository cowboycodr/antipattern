import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";
import { renderComment } from "./commentRenderer.js";
import type {
  AntipatternConfig,
  AntipatternReport,
  CodexPromptContext,
  Finding,
  ReportTarget,
} from "./types.js";
import { VERSION } from "./types.js";
import { clampScore, scoreToRiskLevel } from "./utils.js";

export const reportSchema = z.object({
  version: z.literal("0.1.0"),
  target: z.object({
    type: z.enum(["pull_request", "issue"]),
    owner: z.string(),
    repo: z.string(),
    number: z.number(),
    sha: z.string().optional(),
  }),
  score: z.number().min(0).max(100),
  riskLevel: z.enum(["low", "medium", "high", "critical-review-burden"]),
  summary: z.string(),
  findings: z.array(
    z.object({
      id: z.string(),
      category: z.enum([
        "evidence",
        "diff-risk",
        "security-claim",
        "policy",
        "maintainer-burden",
        "quality-signal",
      ]),
      severity: z.enum(["info", "low", "medium", "high"]),
      title: z.string(),
      detail: z.string(),
      scoreImpact: z.number(),
      suggestedAction: z.string(),
    }),
  ),
  suggestedLabels: z.array(z.string()),
  suggestedComment: z.string(),
  shouldRunCodexSecondPass: z.boolean(),
  codexPromptContext: z.object({
    safeSummary: z.string(),
    diffSummary: z.string(),
    evidenceGaps: z.array(z.string()),
    questionsForCodex: z.array(z.string()),
  }),
});

export function shouldRunCodexSecondPass(
  score: number,
  config: AntipatternConfig,
  manualCommand?: boolean,
): boolean {
  if (!config.codex.enabled || config.codex.mode === "never") return false;
  if (config.codex.mode === "always") return true;
  if (config.codex.mode === "manual") return Boolean(manualCommand);
  return score < config.codex.thresholdBelow;
}

export function createReport(params: {
  target: ReportTarget;
  rawScore: number;
  summary: string;
  findings: Finding[];
  suggestedLabels: string[];
  codexPromptContext: CodexPromptContext;
  config: AntipatternConfig;
  manualCommand?: boolean;
}): AntipatternReport {
  const score = clampScore(params.rawScore);
  const reportWithoutComment: AntipatternReport = {
    version: VERSION,
    target: params.target,
    score,
    riskLevel: scoreToRiskLevel(score),
    summary: params.summary,
    findings: params.findings,
    suggestedLabels: params.suggestedLabels,
    suggestedComment: "",
    shouldRunCodexSecondPass: shouldRunCodexSecondPass(score, params.config, params.manualCommand),
    codexPromptContext: params.codexPromptContext,
  };

  const report = {
    ...reportWithoutComment,
    suggestedComment: renderComment(reportWithoutComment, params.config),
  };

  return reportSchema.parse(report);
}

export function writeReport(report: AntipatternReport, path: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`, "utf8");
}
