import { minimatch } from "minimatch";
import { hasTestOutput, hasWhyWhat, truncateText } from "../utils.js";
import { isSourceFile, isTestFile } from "./templates.js";
const lockfiles = new Set([
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "Cargo.lock",
    "go.sum",
    "poetry.lock",
    "uv.lock",
]);
const manifests = new Set([
    "package.json",
    "Cargo.toml",
    "go.mod",
    "pyproject.toml",
    "requirements.txt",
    "Gemfile",
]);
function isRiskyPath(filename, pattern) {
    return minimatch(filename, pattern, { dot: true, nocase: true });
}
function riskyPathImpact(filename) {
    if (/^\.github\/workflows\//i.test(filename))
        return -15;
    if (/\/?(auth|security|crypto|permissions|secrets)\//i.test(filename))
        return -15;
    if (/\/?migrations?\//i.test(filename))
        return -10;
    if (lockfiles.has(filename))
        return -5;
    return -5;
}
function isManifest(filename) {
    return manifests.has(filename) || /(^|\/)package\.json$/i.test(filename);
}
function isLockfile(filename) {
    return (lockfiles.has(filename) ||
        /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$/i.test(filename));
}
function repositoryHasLockfile(input) {
    return (input.repositoryFiles ?? []).some(isLockfile);
}
function hasManifestForLockfile(filename, changedFiles) {
    if (filename.endsWith("package-lock.json") ||
        filename.endsWith("pnpm-lock.yaml") ||
        filename.endsWith("yarn.lock")) {
        return changedFiles.has("package.json");
    }
    if (filename.endsWith("Cargo.lock"))
        return changedFiles.has("Cargo.toml");
    if (filename.endsWith("go.sum"))
        return changedFiles.has("go.mod");
    return [...changedFiles].some(isManifest);
}
export function diffRiskFindings(input, config) {
    const findings = [];
    const filesChanged = input.changedFiles.length;
    const linesChanged = input.changedFiles.reduce((total, file) => total + file.additions + file.deletions, 0);
    const changedFileNames = new Set(input.changedFiles.map((file) => file.filename));
    const body = input.body ?? "";
    if (filesChanged > config.pullRequests.maxFilesChangedBeforeWarning) {
        findings.push({
            id: "too-many-files-changed",
            category: "diff-risk",
            severity: "medium",
            title: "Changes more files than configured review threshold",
            detail: `${filesChanged} files changed; configured warning threshold is ${config.pullRequests.maxFilesChangedBeforeWarning}.`,
            scoreImpact: -10,
            suggestedAction: "Ask the contributor to split unrelated work or explain the scope.",
        });
    }
    if (linesChanged > config.pullRequests.maxLinesChangedBeforeWarning) {
        findings.push({
            id: "too-many-lines-changed",
            category: "diff-risk",
            severity: "medium",
            title: "Changes more lines than configured review threshold",
            detail: `${linesChanged} lines changed; configured warning threshold is ${config.pullRequests.maxLinesChangedBeforeWarning}.`,
            scoreImpact: -10,
            suggestedAction: "Ask for a scope explanation or smaller PR.",
        });
    }
    const riskyMatches = input.changedFiles.filter((file) => config.pullRequests.riskyPaths.some((pattern) => isRiskyPath(file.filename, pattern)));
    if (riskyMatches.length > 0) {
        const impact = Math.max(-25, riskyMatches.reduce((total, file) => total + riskyPathImpact(file.filename), 0));
        findings.push({
            id: "risky-paths-touched",
            category: "diff-risk",
            severity: impact <= -20 ? "high" : "medium",
            title: "Risk-sensitive paths changed",
            detail: `Touched ${truncateText(riskyMatches.map((file) => file.filename).join(", "), 180)}.`,
            scoreImpact: impact,
            suggestedAction: "Review with extra care and ask for targeted tests or rationale.",
        });
    }
    const changedLockfiles = input.changedFiles.filter((file) => isLockfile(file.filename));
    for (const file of changedLockfiles) {
        if (!hasManifestForLockfile(file.filename, changedFileNames)) {
            findings.push({
                id: "lockfile-without-manifest",
                category: "diff-risk",
                severity: "medium",
                title: "Lockfile changed without matching manifest change",
                detail: `${file.filename} changed, but the matching dependency manifest was not changed.`,
                scoreImpact: -15,
                suggestedAction: "Ask why dependency resolution changed without a manifest change.",
            });
            break;
        }
    }
    const manifestChanged = input.changedFiles.some((file) => isManifest(file.filename));
    const lockfileChanged = input.changedFiles.some((file) => isLockfile(file.filename));
    if (manifestChanged && !lockfileChanged && repositoryHasLockfile(input)) {
        findings.push({
            id: "manifest-without-lockfile",
            category: "diff-risk",
            severity: "low",
            title: "Manifest changed without lockfile update",
            detail: "The project has a lockfile, but dependency manifests changed without a matching lockfile change.",
            scoreImpact: -10,
            suggestedAction: "Ask for the lockfile update or an explanation.",
        });
    }
    const workflowChanged = input.changedFiles.some((file) => /^\.github\/workflows\//i.test(file.filename));
    if (workflowChanged && input.isFirstTimeContributor) {
        findings.push({
            id: "first-time-contributor-workflow-change",
            category: "diff-risk",
            severity: "high",
            title: "GitHub Actions workflow changed by a first-time contributor",
            detail: "Workflow changes can affect repository automation and secret exposure.",
            scoreImpact: -20,
            suggestedAction: "Review workflow changes carefully before trusting automation.",
        });
    }
    const authSecuritySourceChanged = input.changedFiles.some((file) => /\/?(auth|security|crypto|permissions|secrets)\//i.test(file.filename) &&
        isSourceFile(file.filename));
    const testsChanged = input.changedFiles.some((file) => isTestFile(file.filename));
    if (authSecuritySourceChanged && !testsChanged && !hasTestOutput(body)) {
        findings.push({
            id: "sensitive-code-without-tests",
            category: "diff-risk",
            severity: "high",
            title: "Auth, security, crypto, or permissions code changed without tests",
            detail: "Sensitive code paths need stronger evidence before maintainer review.",
            scoreImpact: -25,
            suggestedAction: "Ask for targeted tests or verification notes.",
        });
    }
    const migrationsChanged = input.changedFiles.some((file) => /\/?(migrations?|schema)\//i.test(file.filename));
    if (migrationsChanged &&
        !/rollback|migration test|schema test|backfill|down migration/i.test(body)) {
        findings.push({
            id: "migration-without-rollback-notes",
            category: "diff-risk",
            severity: "medium",
            title: "Migration or schema change lacks rollback or test notes",
            detail: "Database and schema changes need operational review context.",
            scoreImpact: -15,
            suggestedAction: "Ask for rollback, migration, or validation notes.",
        });
    }
    const generatedLooking = linesChanged > 600 &&
        input.diffText &&
        /(generated by|do not edit|auto-generated|minified|sourceMappingURL)/i.test(input.diffText);
    if (generatedLooking && !hasWhyWhat(body)) {
        findings.push({
            id: "large-generated-looking-diff",
            category: "diff-risk",
            severity: "medium",
            title: "Large generated-looking diff has little explanation",
            detail: "Generated or bulk diffs are expensive to review without context.",
            scoreImpact: -10,
            suggestedAction: "Ask for generation instructions and review boundaries.",
        });
    }
    return findings;
}
//# sourceMappingURL=diffRisk.js.map