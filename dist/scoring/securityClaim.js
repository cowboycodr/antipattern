import { containsAny, hasImpactStatement, hasRemediationSuggestion, hasReproductionSteps, hasScopeStatement, } from "../utils.js";
const securityTerms = [
    "security",
    "vulnerability",
    "exploit",
    "cve",
    "xss",
    "csrf",
    "ssrf",
    "sql injection",
    "rce",
    "remote code execution",
    "privilege escalation",
    "authentication bypass",
    "data leak",
];
export function isSecurityClaim(text, labels, config) {
    return (containsAny(text, securityTerms) ||
        containsAny(text, config.securityReports.highSeverityWords) ||
        labels.some((label) => /security|vulnerability|cve/i.test(label)));
}
export function hasHighSeverityLanguage(text, config) {
    return containsAny(text, config.securityReports.highSeverityWords);
}
function hasSecurityProof(text) {
    const concreteProof = /curl\s+|payload|stack trace|crash log|exploit|request:\s|response:\s/i.test(text);
    if (concreteProof)
        return true;
    return hasReproductionSteps(text);
}
export function securityClaimFindings(text, labels, config) {
    if (!isSecurityClaim(text, labels, config))
        return [];
    const findings = [];
    const hasPoC = hasSecurityProof(text);
    const hasImpact = hasImpactStatement(text);
    const hasScope = hasScopeStatement(text);
    const hasRemediation = hasRemediationSuggestion(text);
    if (config.securityReports.requirePoC && !hasPoC) {
        findings.push({
            id: "security-missing-poc",
            category: "security-claim",
            severity: "high",
            title: "Security claim has no working PoC or reproduction",
            detail: "A security report needs concrete evidence before maintainers can assess urgency.",
            scoreImpact: -30,
            suggestedAction: "Ask for a safe proof of concept or reproducible steps.",
        });
    }
    if (config.securityReports.requireImpact && !hasImpact) {
        findings.push({
            id: "security-missing-impact",
            category: "security-claim",
            severity: "high",
            title: "Security impact is not explained",
            detail: "The report uses security framing without stating who is affected or what can happen.",
            scoreImpact: -15,
            suggestedAction: "Ask for impact and exploitability details.",
        });
    }
    if (hasHighSeverityLanguage(text, config) && (!hasPoC || !hasImpact)) {
        findings.push({
            id: "security-high-severity-without-evidence",
            category: "security-claim",
            severity: "medium",
            title: "High-severity language is not backed by evidence",
            detail: "Urgent terms should be paired with reproduction, impact, and scope details.",
            scoreImpact: -15,
            suggestedAction: "Ask the contributor to support severity claims with evidence.",
        });
    }
    if (config.securityReports.requireScope && !hasScope) {
        findings.push({
            id: "security-missing-scope",
            category: "security-claim",
            severity: "medium",
            title: "Security scope is unclear",
            detail: "Affected versions, components, or configurations are not identified.",
            scoreImpact: -10,
            suggestedAction: "Ask for affected versions and scope.",
        });
    }
    if (config.securityReports.requireRemediationSuggestion && !hasRemediation) {
        findings.push({
            id: "security-missing-remediation",
            category: "security-claim",
            severity: "low",
            title: "No remediation suggestion",
            detail: "A suggested mitigation can help maintainers triage faster.",
            scoreImpact: -5,
            suggestedAction: "Ask for mitigation or remediation ideas if available.",
        });
    }
    if (hasPoC && hasImpact && hasScope) {
        findings.push({
            id: "security-threat-model-present",
            category: "quality-signal",
            severity: "info",
            title: "Security evidence includes impact and scope",
            detail: "The report gives maintainers enough structure for initial security triage.",
            scoreImpact: 15,
            suggestedAction: "Proceed with normal security triage.",
        });
    }
    return findings;
}
//# sourceMappingURL=securityClaim.js.map