import type { AntipatternConfig, BaseScoreInput, Finding } from "../types.js";
import { containsAny, hasPromptInjectionText } from "../utils.js";

export function policyFindings(input: BaseScoreInput, config: AntipatternConfig): Finding[] {
  const findings: Finding[] = [];
  const text = `${input.title}\n${input.body}`;

  if (hasPromptInjectionText(text)) {
    findings.push({
      id: "untrusted-instruction-like-text",
      category: "policy",
      severity: "low",
      title: "Instruction-like text will be treated as untrusted",
      detail:
        "The contribution contains text that resembles tool or prompt instructions; it is ignored for automation control.",
      scoreImpact: 0,
      suggestedAction: "Review the substantive report content only.",
    });
  }

  if (!config.aiPolicy.requireDisclosureIfRepoPolicyExists || !input.policyFiles) return findings;

  const policyText = Object.values(input.policyFiles).join("\n");
  const repoHasDisclosurePolicy = containsAny(policyText, config.aiPolicy.disclosurePhrases);
  const contributionAcknowledgesPolicy = containsAny(text, config.aiPolicy.disclosurePhrases);

  if (repoHasDisclosurePolicy && !contributionAcknowledgesPolicy) {
    findings.push({
      id: "repo-assistance-policy-not-acknowledged",
      category: "policy",
      severity: "low",
      title: "Repository assistance-disclosure policy is not acknowledged",
      detail:
        "The repository appears to document disclosure expectations, but this contribution does not mention compliance.",
      scoreImpact: -5,
      suggestedAction:
        "Ask the contributor to confirm they followed the repository contribution policy.",
    });
  }

  return findings;
}
