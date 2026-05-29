#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Command } from "commander";
import { loadConfig } from "./config.js";
import { createGitHubClient, fetchIssueForScoring, fetchPullRequestForScoring } from "./github.js";
import { writeReport } from "./report.js";
import { scoreContribution } from "./scoring/index.js";
import { VERSION } from "./types.js";
import { listRepositoryFiles } from "./utils.js";
function readJson(path) {
    return JSON.parse(readFileSync(path, "utf8"));
}
function labelsFromPayload(labels) {
    if (!Array.isArray(labels))
        return [];
    return labels
        .map((label) => {
        if (typeof label === "string")
            return label;
        if (label && typeof label === "object" && "name" in label) {
            return String(label.name ?? "");
        }
        return "";
    })
        .filter(Boolean);
}
function changedFilesFromPayload(payload) {
    const antipattern = payload.antipattern;
    if (!Array.isArray(antipattern?.changedFiles))
        return [];
    return antipattern.changedFiles.map((file) => {
        const value = file;
        const additions = Number(value.additions ?? 0);
        const deletions = Number(value.deletions ?? 0);
        return {
            filename: String(value.filename ?? ""),
            status: value.status,
            additions,
            deletions,
            changes: Number(value.changes ?? additions + deletions),
            patch: value.patch,
        };
    });
}
function eventNameFromPayload(payload) {
    const explicit = payload.eventName ?? payload.event_name;
    if (typeof explicit === "string")
        return explicit;
    if ("pull_request" in payload)
        return "pull_request";
    if ("issue" in payload && "comment" in payload)
        return "issue_comment";
    if ("issue" in payload)
        return "issues";
    throw new Error("Could not determine event type from event JSON.");
}
function repoTarget(payload) {
    const repository = payload.repository;
    if (repository?.owner?.login && repository.name)
        return { owner: repository.owner.login, repo: repository.name };
    if (repository?.full_name) {
        const [owner, repo] = repository.full_name.split("/");
        if (owner && repo)
            return { owner, repo };
    }
    return { owner: "local", repo: "repository" };
}
function scoreInputFromEvent(payload, options) {
    const eventName = eventNameFromPayload(payload);
    const target = repoTarget(payload);
    const repositoryFiles = listRepositoryFiles(options.repoPath);
    const antipattern = payload.antipattern;
    if (eventName === "pull_request") {
        const pr = payload.pull_request;
        if (!pr)
            throw new Error("pull_request event JSON is missing pull_request.");
        const number = Number(pr.number ?? payload.number ?? 0);
        const head = pr.head;
        const input = {
            target: {
                type: "pull_request",
                owner: target.owner,
                repo: target.repo,
                number,
                sha: head?.sha,
            },
            title: String(pr.title ?? ""),
            body: String(pr.body ?? ""),
            labels: labelsFromPayload(pr.labels),
            author: pr.user?.login,
            authorAssociation: String(pr.author_association ?? ""),
            repositoryFiles,
            changedFiles: changedFilesFromPayload(payload),
            diffText: antipattern?.diffText,
            isFirstTimeContributor: pr.author_association === "FIRST_TIME_CONTRIBUTOR" ||
                pr.author_association === "FIRST_TIMER",
        };
        return input;
    }
    if (eventName === "issues") {
        const issue = payload.issue;
        if (!issue)
            throw new Error("issues event JSON is missing issue.");
        const input = {
            target: {
                type: "issue",
                owner: target.owner,
                repo: target.repo,
                number: Number(issue.number ?? 0),
            },
            title: String(issue.title ?? ""),
            body: String(issue.body ?? ""),
            labels: labelsFromPayload(issue.labels),
            author: issue.user?.login,
            authorAssociation: String(issue.author_association ?? ""),
            repositoryFiles,
        };
        return input;
    }
    throw new Error("Local issue_comment scoring needs GitHub API context; use score-pr or score-issue.");
}
function tokenFromEnv() {
    const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
    if (!token)
        throw new Error("Set GITHUB_TOKEN or GH_TOKEN for GitHub API scoring commands.");
    return token;
}
function emitReport(report, options) {
    if (options.out) {
        writeReport(report, resolve(options.out));
    }
    if (options.comment) {
        process.stdout.write(`${report.suggestedComment}\n`);
        return;
    }
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
const program = new Command();
program
    .name("antipattern")
    .description("Score GitHub issues and pull requests for review-readiness.")
    .version(VERSION);
program
    .command("score")
    .description("Score a local GitHub event JSON payload.")
    .requiredOption("--event <path>", "Path to a GitHub event JSON payload.")
    .option("--repo <path>", "Local repository path for policy and path validation.", ".")
    .option("--config <path>", "Optional config path.")
    .option("--out <path>", "Write machine-readable report JSON to a file.")
    .option("--comment", "Print the rendered GitHub comment instead of JSON.")
    .action((options) => {
    const repoPath = resolve(options.repo);
    const config = loadConfig(repoPath, options.config);
    const payload = readJson(resolve(options.event));
    const input = scoreInputFromEvent(payload, { repoPath });
    const report = scoreContribution(input, config);
    emitReport(report, options);
});
program
    .command("score-pr")
    .description("Score a pull request using the GitHub API.")
    .requiredOption("--owner <owner>", "Repository owner.")
    .requiredOption("--repo <repo>", "Repository name.")
    .requiredOption("--pr <number>", "Pull request number.")
    .option("--config <path>", "Optional config path.")
    .option("--out <path>", "Write machine-readable report JSON to a file.")
    .option("--comment", "Print the rendered GitHub comment instead of JSON.")
    .action(async (options) => {
    const config = loadConfig(process.cwd(), options.config);
    const client = createGitHubClient(tokenFromEnv());
    const input = await fetchPullRequestForScoring(client, {
        type: "pull_request",
        owner: options.owner,
        repo: options.repo,
        number: Number(options.pr),
    }, config);
    const report = scoreContribution(input, config);
    emitReport(report, options);
});
program
    .command("score-issue")
    .description("Score an issue using the GitHub API.")
    .requiredOption("--owner <owner>", "Repository owner.")
    .requiredOption("--repo <repo>", "Repository name.")
    .requiredOption("--issue <number>", "Issue number.")
    .option("--config <path>", "Optional config path.")
    .option("--out <path>", "Write machine-readable report JSON to a file.")
    .option("--comment", "Print the rendered GitHub comment instead of JSON.")
    .action(async (options) => {
    const config = loadConfig(process.cwd(), options.config);
    const client = createGitHubClient(tokenFromEnv());
    const input = await fetchIssueForScoring(client, {
        type: "issue",
        owner: options.owner,
        repo: options.repo,
        number: Number(options.issue),
    }, config);
    const report = scoreContribution(input, config);
    emitReport(report, options);
});
program.parseAsync(process.argv).catch((error) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`antipattern: ${message}\n`);
    process.exitCode = 1;
});
//# sourceMappingURL=cli.js.map