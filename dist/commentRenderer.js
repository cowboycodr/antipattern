import { sortFindings, truncateText } from "./utils.js";
function maintainerAction(report) {
    if (report.findings.some((finding) => finding.id.includes("missing-poc")))
        return "Ask for PoC";
    if (report.findings.some((finding) => finding.id.includes("missing-tests")))
        return "Ask for tests";
    if (report.findings.some((finding) => finding.id.includes("missing-repro")))
        return "Ask for repro";
    if (report.score >= 85)
        return "Ready for review";
    if (report.score >= 70)
        return "Skim only";
    return "Do not deep-review yet";
}
function contributorSteps(report) {
    const steps = new Set();
    for (const finding of report.findings) {
        if (finding.id.includes("missing-tests"))
            steps.add("Add test output.");
        if (finding.id.includes("missing-repro"))
            steps.add("Add reproduction steps.");
        if (report.target.type === "pull_request" &&
            (finding.id.includes("scope") || finding.id.includes("unrelated"))) {
            steps.add("Narrow the diff.");
        }
        if (finding.category === "security-claim")
            steps.add("Explain security impact.");
        if (finding.id.includes("missing-linked-issue"))
            steps.add("Link issue.");
        if (finding.id.includes("template"))
            steps.add("Fill missing template fields.");
    }
    if (steps.size === 0)
        steps.add("Keep the summary, test notes, and scope clear for review.");
    return [...steps].slice(0, 6);
}
export function renderComment(report, config) {
    const negativeFindings = sortFindings(report.findings.filter((finding) => finding.scoreImpact < 0));
    const topFindings = negativeFindings.slice(0, 3);
    const findingLines = topFindings.length > 0
        ? topFindings
            .map((finding, index) => `${index + 1}. ${finding.title} — ${finding.detail}`)
            .join("\n")
        : "1. No major review-readiness gaps found - maintainers should still skim normally.";
    const steps = contributorSteps(report)
        .map((step) => `- ${step}`)
        .join("\n");
    const comment = `### antipattern review-readiness check

Score: ${report.score}/100 — ${report.riskLevel}

${report.summary}

Top findings:
${findingLines}

Suggested maintainer action:
- ${maintainerAction(report)}

Suggested contributor next steps:
${steps}

antipattern scores review-readiness and maintainer burden. It does not determine whether content was AI-generated.`;
    return truncateText(comment, config.output.maxCommentLength);
}
//# sourceMappingURL=commentRenderer.js.map