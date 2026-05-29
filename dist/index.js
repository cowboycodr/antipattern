import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as core from "@actions/core";
import { loadConfig } from "./config.js";
import { applySuggestedLabels, createGitHubClient, createNeutralCheckRun, eventReferenceFromPayload, fetchContributionForScoring, postReportComment, } from "./github.js";
import { writeReport } from "./report.js";
import { scoreContribution } from "./scoring/index.js";
function inputBoolean(name) {
    return core.getInput(name).toLowerCase() === "true";
}
function eventPayload() {
    const eventPath = process.env.GITHUB_EVENT_PATH;
    if (!eventPath || !existsSync(eventPath)) {
        throw new Error("GITHUB_EVENT_PATH is not set or does not exist.");
    }
    return JSON.parse(readFileSync(eventPath, "utf8"));
}
export async function run() {
    const workspace = process.env.GITHUB_WORKSPACE ?? process.cwd();
    const configPath = core.getInput("config-path") || undefined;
    const dryRun = inputBoolean("dry-run");
    const reportPathInput = core.getInput("report-path") || "antipattern-report.json";
    const reportPath = resolve(workspace, reportPathInput);
    const config = loadConfig(workspace, configPath);
    const eventName = process.env.GITHUB_EVENT_NAME ?? "";
    const payload = eventPayload();
    const ref = eventReferenceFromPayload(eventName, payload);
    if ("skipReason" in ref) {
        core.info(ref.skipReason);
        return;
    }
    const token = core.getInput("github-token") || process.env.GITHUB_TOKEN;
    if (!token)
        throw new Error("github-token input or GITHUB_TOKEN is required.");
    const client = createGitHubClient(token);
    const input = await fetchContributionForScoring(client, ref, config);
    const report = scoreContribution(input, config);
    writeReport(report, reportPath);
    core.setOutput("score", String(report.score));
    core.setOutput("risk-level", report.riskLevel);
    core.setOutput("report-path", reportPath);
    core.setOutput("suggested-comment", report.suggestedComment);
    core.setOutput("should-run-codex-second-pass", String(report.shouldRunCodexSecondPass));
    await core.summary
        .addHeading("antipattern review-readiness")
        .addRaw(report.suggestedComment)
        .write();
    if (dryRun) {
        core.info("Dry run enabled; not posting comments, labels, or check runs.");
        core.info(report.suggestedComment);
        return;
    }
    if (config.mode !== "check-only") {
        await postReportComment(client, report);
    }
    if ((config.mode === "label-apply" || config.mode === "strict") && !config.labels.suggestOnly) {
        await applySuggestedLabels(client, report);
    }
    if (config.mode === "check-only" || config.mode === "strict") {
        await createNeutralCheckRun(client, report, config);
    }
}
if (process.env.GITHUB_ACTIONS === "true") {
    run().catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        core.setFailed(message);
    });
}
//# sourceMappingURL=index.js.map