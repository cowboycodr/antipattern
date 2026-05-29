import { suggestedLabelsFromFindings } from "../labels.js";
import { createReport } from "../report.js";
import { extractReferencedPaths, hasAccountabilityLanguage, hasConcreteReferences, hasReproductionSteps, isGenericContribution, sanitizeUntrustedText, sortFindings, truncateText, } from "../utils.js";
import { policyFindings } from "./policy.js";
import { isSecurityClaim, securityClaimFindings } from "./securityClaim.js";
import { issueTemplateFindings } from "./templates.js";
function isBugReport(input) {
    const text = `${input.title}\n${input.body}`;
    return (/bug|crash|error|exception|regression|broken|fails?|incorrect|unexpected/i.test(text) ||
        input.labels.some((label) => /bug|defect|regression/i.test(label)));
}
function maintainerBurdenFindings(input) {
    const findings = [];
    const text = `${input.title}\n${input.body}`;
    if (isGenericContribution(input.title, input.body)) {
        findings.push({
            id: "generic-title-or-body",
            category: "maintainer-burden",
            severity: "medium",
            title: "Title or body is too generic",
            detail: "The report does not give maintainers enough concrete context to triage quickly.",
            scoreImpact: -10,
            suggestedAction: "Ask for a specific title, observed behavior, and affected area.",
        });
    }
    const claimCount = (text.match(/\b(should|broken|fails?|vulnerable|critical|incorrect|unsafe)\b/gi) ?? []).length;
    if (claimCount >= 3 && !hasConcreteReferences(text)) {
        findings.push({
            id: "claims-without-references",
            category: "maintainer-burden",
            severity: "medium",
            title: "Claims lack concrete file or function references",
            detail: "Several claims are made without pointing to files, functions, logs, or lines.",
            scoreImpact: -10,
            suggestedAction: "Ask for concrete references or logs that support the claims.",
        });
    }
    const missingPaths = extractReferencedPaths(text).filter((path) => input.repositoryFiles && !input.repositoryFiles.includes(path));
    if (missingPaths.length > 0) {
        findings.push({
            id: "referenced-files-do-not-exist",
            category: "maintainer-burden",
            severity: "high",
            title: "Referenced files were not found in the repository snapshot",
            detail: `Could not find ${truncateText(missingPaths.join(", "), 180)}.`,
            scoreImpact: -20,
            suggestedAction: "Ask the contributor to correct file references.",
        });
    }
    if ((input.recentAuthorItemsCount ?? 0) >= 3) {
        findings.push({
            id: "repeated-author-content",
            category: "maintainer-burden",
            severity: "low",
            title: "Similar recent submissions from the same author may need triage batching",
            detail: "Several recent items from the same author were detected by the API adapter.",
            scoreImpact: -10,
            suggestedAction: "Consider batching triage before deep review.",
        });
    }
    return findings;
}
function qualityFindings(input) {
    const findings = [];
    const text = `${input.title}\n${input.body}`;
    if (hasReproductionSteps(text)) {
        findings.push({
            id: "clear-repro-steps",
            category: "quality-signal",
            severity: "info",
            title: "Clear reproduction steps present",
            detail: "The report includes a concrete reproduction path.",
            scoreImpact: 10,
            suggestedAction: "Use the reproduction details for triage.",
        });
    }
    if (hasAccountabilityLanguage(text)) {
        findings.push({
            id: "accountability-language-present",
            category: "quality-signal",
            severity: "info",
            title: "Verification accountability language present",
            detail: "The contributor states how they tested or verified the report.",
            scoreImpact: 5,
            suggestedAction: "Use the stated verification as a starting point.",
        });
    }
    if (input.comments?.some((comment) => /maintainer|member|owner|collaborator/i.test(comment.authorAssociation ?? "") &&
        /thanks|requested|please|could you|can you/i.test(comment.body))) {
        findings.push({
            id: "maintainer-requested-follow-up-present",
            category: "quality-signal",
            severity: "info",
            title: "Maintainer-requested follow-up is present",
            detail: "The thread includes a follow-up response path from a maintainer.",
            scoreImpact: 10,
            suggestedAction: "Check whether the follow-up satisfies the request.",
        });
    }
    return findings;
}
function lowerCaseFirst(value) {
    return value.length > 0 ? `${value[0].toLowerCase()}${value.slice(1)}` : value;
}
function issueSummary(score, negativeFindings) {
    if (score >= 85)
        return "This issue appears review-ready with low maintainer burden.";
    if (negativeFindings.length === 0)
        return "This issue has limited detected review-readiness risk.";
    const top = sortFindings(negativeFindings)[0];
    return `This issue needs contributor follow-up before deep triage, mainly because: ${lowerCaseFirst(top.title)}.`;
}
export function scoreIssue(input, config) {
    const text = `${input.title}\n${input.body}`;
    const relevantToBugOrSecurity = isBugReport(input) || isSecurityClaim(text, input.labels, config);
    const findings = [
        ...issueTemplateFindings(input, config, relevantToBugOrSecurity),
        ...securityClaimFindings(text, input.labels, config),
        ...maintainerBurdenFindings(input),
        ...policyFindings(input, config),
        ...qualityFindings(input),
    ];
    const rawScore = 100 + findings.reduce((total, finding) => total + finding.scoreImpact, 0);
    const negativeFindings = findings.filter((finding) => finding.scoreImpact < 0);
    const suggestedLabels = suggestedLabelsFromFindings(findings, config);
    const bodyPreview = sanitizeUntrustedText(input.body, 1800);
    const evidenceGaps = negativeFindings
        .filter((finding) => finding.category === "evidence" || finding.category === "security-claim")
        .map((finding) => finding.title);
    return createReport({
        target: input.target,
        rawScore,
        summary: issueSummary(rawScore, negativeFindings),
        findings,
        suggestedLabels,
        config,
        manualCommand: input.manualCommand,
        codexPromptContext: {
            safeSummary: sanitizeUntrustedText(`# ${input.title}\n\n${bodyPreview}`, 2200),
            diffSummary: "No diff is available for issue scoring.",
            evidenceGaps,
            questionsForCodex: [
                "Are the reproduction, environment, expected/actual, impact, and scope details sufficient?",
                "Do any claims require file, function, log, or version references before maintainer review?",
            ],
        },
    });
}
//# sourceMappingURL=issue.js.map