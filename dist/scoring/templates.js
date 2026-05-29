import { hasEnvironmentInfo, hasExpectedActual, hasReproductionSteps, hasTestOutput, hasWhyWhat, } from "../utils.js";
export function issueTemplateFindings(input, config, relevantToBugOrSecurity) {
    const findings = [];
    const body = input.body ?? "";
    if (relevantToBugOrSecurity &&
        config.issueTemplates.requireReproduction &&
        !hasReproductionSteps(body)) {
        findings.push({
            id: "missing-repro-steps",
            category: "evidence",
            severity: "high",
            title: "Missing reproduction steps",
            detail: "Maintainers need a concrete path to reproduce before deep triage is useful.",
            scoreImpact: -20,
            suggestedAction: "Ask the contributor for a minimal reproduction or proof of concept.",
        });
    }
    if (relevantToBugOrSecurity &&
        config.issueTemplates.requireExpectedActual &&
        !hasExpectedActual(body)) {
        findings.push({
            id: "missing-expected-actual",
            category: "evidence",
            severity: "medium",
            title: "Missing expected vs actual behavior",
            detail: "The report does not clearly compare what should happen with what happened.",
            scoreImpact: -10,
            suggestedAction: "Ask for expected and actual behavior.",
        });
    }
    if (relevantToBugOrSecurity &&
        config.issueTemplates.requireEnvironment &&
        !hasEnvironmentInfo(body)) {
        findings.push({
            id: "missing-environment",
            category: "evidence",
            severity: "medium",
            title: "Missing environment or version details",
            detail: "Version, platform, or runtime details are needed to reproduce the report reliably.",
            scoreImpact: -10,
            suggestedAction: "Ask for versions, OS/runtime, and affected configuration.",
        });
    }
    if (relevantToBugOrSecurity && findings.length >= 2) {
        findings.push({
            id: "ignored-issue-template",
            category: "evidence",
            severity: "low",
            title: "Issue template appears incomplete",
            detail: "Several standard issue-template fields are missing or too sparse.",
            scoreImpact: -10,
            suggestedAction: "Ask the contributor to fill the missing template fields.",
        });
    }
    return findings;
}
export function pullRequestTemplateFindings(input, config) {
    const findings = [];
    const body = input.body ?? "";
    const sourceChanged = input.changedFiles.some((file) => isSourceFile(file.filename));
    const testsChanged = input.changedFiles.some((file) => isTestFile(file.filename));
    if (!hasWhyWhat(`${input.title}\n${body}`)) {
        findings.push({
            id: "missing-pr-why-what",
            category: "evidence",
            severity: "medium",
            title: "PR does not explain why or what changed",
            detail: "The description lacks enough context for maintainers to choose a review strategy.",
            scoreImpact: -10,
            suggestedAction: "Ask for a concise summary, motivation, and review notes.",
        });
    }
    if (config.pullRequests.requireTestsForSourceChanges && sourceChanged && !hasTestOutput(body)) {
        findings.push({
            id: "missing-tests-source-pr",
            category: "evidence",
            severity: "high",
            title: "No test command or output for source changes",
            detail: "The PR changes source files but does not show how it was verified.",
            scoreImpact: -15,
            suggestedAction: "Ask for test output or a clear manual verification note.",
        });
    }
    if (sourceChanged && testsChanged) {
        findings.push({
            id: "regression-test-included",
            category: "quality-signal",
            severity: "info",
            title: "Test or regression coverage included",
            detail: "The diff includes test files alongside source changes.",
            scoreImpact: 15,
            suggestedAction: "Prioritize normal review if the tests match the stated behavior.",
        });
    }
    if (hasTestOutput(body)) {
        findings.push({
            id: "test-output-included",
            category: "quality-signal",
            severity: "info",
            title: "Test output included",
            detail: "The PR body includes a test command or verification output.",
            scoreImpact: 10,
            suggestedAction: "Use the test notes to guide review.",
        });
    }
    return findings;
}
export function isSourceFile(filename) {
    if (isTestFile(filename))
        return false;
    if (/\.(md|mdx|txt|png|jpg|jpeg|gif|svg|lock|json)$/i.test(filename)) {
        return filename.endsWith("package.json") || filename.endsWith("tsconfig.json");
    }
    return /\.(ts|tsx|js|jsx|mjs|cjs|py|rb|go|rs|java|kt|cs|php|swift|c|cc|cpp|h|hpp)$/i.test(filename);
}
export function isTestFile(filename) {
    return (/(^|\/)(__tests__|test|tests|spec)\//i.test(filename) ||
        /\.(test|spec)\.(ts|tsx|js|jsx|py|rb|go|rs)$/i.test(filename));
}
//# sourceMappingURL=templates.js.map