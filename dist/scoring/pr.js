import { suggestedLabelsFromFindings } from "../labels.js";
import { createReport } from "../report.js";
import { extractReferencedPaths, hasAccountabilityLanguage, hasConcreteReferences, hasReproductionSteps, hasWhyWhat, isGenericContribution, sanitizeUntrustedText, sortFindings, truncateText, } from "../utils.js";
import { diffRiskFindings } from "./diffRisk.js";
import { policyFindings } from "./policy.js";
import { securityClaimFindings } from "./securityClaim.js";
import { pullRequestTemplateFindings } from "./templates.js";
function hasLinkedIssue(text) {
    return /(fixes|closes|resolves)\s+#\d+|https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/issues\/\d+/i.test(text);
}
function topLevelArea(filename) {
    const parts = filename.split("/");
    if (parts[0] === "src" && parts[1])
        return `src/${parts[1]}`;
    return parts[0] ?? filename;
}
function maintainerBurdenFindings(input, config) {
    const findings = [];
    const text = `${input.title}\n${input.body}\n${input.commitMessages?.join("\n") ?? ""}`;
    const filesChanged = input.changedFiles.length;
    const linesChanged = input.changedFiles.reduce((total, file) => total + file.additions + file.deletions, 0);
    if (isGenericContribution(input.title, input.body)) {
        findings.push({
            id: "generic-title-or-body",
            category: "maintainer-burden",
            severity: "medium",
            title: "Title or body is too generic",
            detail: "The PR does not give maintainers enough concrete context to plan review.",
            scoreImpact: -10,
            suggestedAction: "Ask for a specific summary, motivation, and review notes.",
        });
    }
    const claimCount = (text.match(/\b(should|broken|fails?|vulnerable|critical|incorrect|unsafe)\b/gi) ?? []).length;
    if (claimCount >= 3 && !hasConcreteReferences(text)) {
        findings.push({
            id: "claims-without-references",
            category: "maintainer-burden",
            severity: "medium",
            title: "Claims lack concrete file or function references",
            detail: "The PR makes several claims without pointing to affected files, functions, or tests.",
            scoreImpact: -10,
            suggestedAction: "Ask for concrete references that support the PR description.",
        });
    }
    const knownFiles = new Set([
        ...(input.repositoryFiles ?? []),
        ...input.changedFiles.map((file) => file.filename),
    ]);
    const missingPaths = extractReferencedPaths(text).filter((path) => knownFiles.size > 0 && !knownFiles.has(path));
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
    const areas = new Set(input.changedFiles.map((file) => topLevelArea(file.filename)));
    if (areas.size >= 5 &&
        filesChanged >= 8 &&
        !/refactor|mechanical|generated|renam(e|ing)/i.test(text)) {
        findings.push({
            id: "multiple-unrelated-changes",
            category: "maintainer-burden",
            severity: "medium",
            title: "PR appears to mix multiple unrelated areas",
            detail: `Changes span ${areas.size} top-level areas without explaining a single review scope.`,
            scoreImpact: -15,
            suggestedAction: "Ask the contributor to split unrelated changes or explain the common purpose.",
        });
    }
    if (config.pullRequests.requireLinkedIssue && linesChanged > 250 && !hasLinkedIssue(text)) {
        findings.push({
            id: "missing-linked-issue",
            category: "maintainer-burden",
            severity: "low",
            title: "Medium or large feature PR has no linked issue",
            detail: "The configured policy asks for linked issue context before reviewing larger feature work.",
            scoreImpact: -5,
            suggestedAction: "Ask for a linked issue or maintainer request.",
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
    const filesChanged = input.changedFiles.length;
    const linesChanged = input.changedFiles.reduce((total, file) => total + file.additions + file.deletions, 0);
    if (hasReproductionSteps(text)) {
        findings.push({
            id: "clear-repro-steps",
            category: "quality-signal",
            severity: "info",
            title: "Clear reproduction steps present",
            detail: "The PR includes a concrete reproduction or verification path.",
            scoreImpact: 10,
            suggestedAction: "Use the reproduction details to guide review.",
        });
    }
    if (filesChanged <= 5 && linesChanged <= 200 && hasWhyWhat(text)) {
        findings.push({
            id: "minimal-focused-diff",
            category: "quality-signal",
            severity: "info",
            title: "Minimal focused diff",
            detail: "The PR is small enough for focused review and includes basic context.",
            scoreImpact: 10,
            suggestedAction: "Proceed with normal review.",
        });
    }
    if (hasAccountabilityLanguage(text)) {
        findings.push({
            id: "accountability-language-present",
            category: "quality-signal",
            severity: "info",
            title: "Verification accountability language present",
            detail: "The contributor states how they tested or verified the change.",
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
function prSummary(score, negativeFindings) {
    if (score >= 85)
        return "This pull request appears review-ready with low maintainer burden.";
    if (negativeFindings.length === 0)
        return "This pull request has limited detected review-readiness risk.";
    const top = sortFindings(negativeFindings)[0];
    return `This pull request needs contributor follow-up before deep review, mainly because: ${lowerCaseFirst(top.title)}.`;
}
function diffSummary(input) {
    const filesChanged = input.changedFiles.length;
    const linesChanged = input.changedFiles.reduce((total, file) => total + file.additions + file.deletions, 0);
    const files = input.changedFiles
        .slice(0, 25)
        .map((file) => `${file.filename} (+${file.additions}/-${file.deletions})`)
        .join("\n");
    const diff = input.diffText
        ? `\n\nDiff excerpt:\n${sanitizeUntrustedText(input.diffText, 3000)}`
        : "";
    return truncateText(`${filesChanged} files changed, ${linesChanged} lines changed.\n${files}${diff}`, 3800);
}
export function scorePullRequest(input, config) {
    const text = `${input.title}\n${input.body}\n${input.commitMessages?.join("\n") ?? ""}`;
    const findings = [
        ...pullRequestTemplateFindings(input, config),
        ...diffRiskFindings(input, config),
        ...securityClaimFindings(text, input.labels, config),
        ...maintainerBurdenFindings(input, config),
        ...policyFindings(input, config),
        ...qualityFindings(input),
    ];
    const rawScore = 100 + findings.reduce((total, finding) => total + finding.scoreImpact, 0);
    const negativeFindings = findings.filter((finding) => finding.scoreImpact < 0);
    const suggestedLabels = suggestedLabelsFromFindings(findings, config);
    const evidenceGaps = negativeFindings
        .filter((finding) => ["evidence", "security-claim", "diff-risk", "maintainer-burden"].includes(finding.category))
        .map((finding) => finding.title);
    return createReport({
        target: input.target,
        rawScore,
        summary: prSummary(rawScore, negativeFindings),
        findings,
        suggestedLabels,
        config,
        manualCommand: input.manualCommand,
        codexPromptContext: {
            safeSummary: sanitizeUntrustedText(`# ${input.title}\n\n${input.body}`, 2200),
            diffSummary: diffSummary(input),
            evidenceGaps,
            questionsForCodex: [
                "Does the PR explain why the change is needed and what changed?",
                "Are test evidence, linked issues, and risky path changes sufficient for maintainer review?",
                "Do contributor claims match the files and diff?",
            ],
        },
    });
}
//# sourceMappingURL=pr.js.map