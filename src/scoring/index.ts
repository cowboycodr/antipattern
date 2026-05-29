import type { AntipatternConfig, AntipatternReport, ScoreInput } from "../types.js";
import { scoreIssue } from "./issue.js";
import { scorePullRequest } from "./pr.js";

export function scoreContribution(input: ScoreInput, config: AntipatternConfig): AntipatternReport {
  if ("changedFiles" in input) return scorePullRequest(input, config);
  return scoreIssue(input, config);
}
