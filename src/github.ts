import { Buffer } from "node:buffer";
import { Octokit } from "@octokit/rest";
import type {
  AntipatternConfig,
  AntipatternReport,
  CommentContext,
  FileChange,
  IssueScoreInput,
  PullRequestScoreInput,
  ScoreInput,
} from "./types.js";

export type GitHubClient = InstanceType<typeof Octokit>;

interface BaseEventReference {
  owner: string;
  repo: string;
  number: number;
  manualCommand?: boolean;
}

export type EventReference =
  | (BaseEventReference & { type: "pull_request" })
  | (BaseEventReference & { type: "issue" });

export interface SkippedEvent {
  skipReason: string;
}

export function createGitHubClient(token: string): GitHubClient {
  return new Octokit({ auth: token });
}

export function parseAntipatternCommand(body: string | undefined): "review" | "rerun" | undefined {
  const match = body?.match(/\/antipattern\s+(review|rerun)\b/i);
  return match?.[1]?.toLowerCase() as "review" | "rerun" | undefined;
}

function repoParts(payload: Record<string, unknown>): { owner: string; repo: string } | undefined {
  const repository = payload.repository as
    | { owner?: { login?: string }; name?: string; full_name?: string }
    | undefined;
  if (repository?.owner?.login && repository.name) {
    return { owner: repository.owner.login, repo: repository.name };
  }
  if (repository?.full_name) {
    const [owner, repo] = repository.full_name.split("/");
    if (owner && repo) return { owner, repo };
  }
  return undefined;
}

export function eventReferenceFromPayload(
  eventName: string,
  payload: Record<string, unknown>,
): EventReference | SkippedEvent {
  const parts = repoParts(payload);
  if (!parts)
    return { skipReason: "Could not determine repository owner/name from event payload." };

  if (eventName === "pull_request") {
    const pr = payload.pull_request as { number?: number } | undefined;
    if (!pr?.number) return { skipReason: "pull_request event did not include a PR number." };
    return { ...parts, type: "pull_request", number: pr.number };
  }

  if (eventName === "issues") {
    const issue = payload.issue as { number?: number; pull_request?: unknown } | undefined;
    if (!issue?.number) return { skipReason: "issues event did not include an issue number." };
    if (issue.pull_request)
      return { skipReason: "Skipping issue event that references a pull request." };
    return { ...parts, type: "issue", number: issue.number };
  }

  if (eventName === "issue_comment") {
    const comment = payload.comment as { body?: string } | undefined;
    const command = parseAntipatternCommand(comment?.body);
    if (!command)
      return {
        skipReason: "issue_comment did not include /antipattern review or /antipattern rerun.",
      };
    const issue = payload.issue as { number?: number; pull_request?: unknown } | undefined;
    if (!issue?.number)
      return { skipReason: "issue_comment event did not include an issue number." };
    return {
      ...parts,
      type: issue.pull_request ? "pull_request" : "issue",
      number: issue.number,
      manualCommand: true,
    };
  }

  return { skipReason: `Unsupported event: ${eventName}.` };
}

function labelNames(labels: Array<string | { name?: string } | null | undefined>): string[] {
  return labels
    .map((label) => (typeof label === "string" ? label : label?.name))
    .filter((label): label is string => Boolean(label));
}

function mapComments(
  comments: Array<{
    body?: string | null;
    author_association?: string;
    user?: { login?: string } | null;
    created_at?: string;
  }>,
): CommentContext[] {
  return comments.map((comment) => ({
    body: comment.body ?? "",
    authorAssociation: comment.author_association,
    author: comment.user?.login,
    createdAt: comment.created_at,
  }));
}

export async function getPRFiles(
  client: GitHubClient,
  owner: string,
  repo: string,
  pullNumber: number,
): Promise<FileChange[]> {
  const files = await client.paginate(client.pulls.listFiles, {
    owner,
    repo,
    pull_number: pullNumber,
    per_page: 100,
  });

  return files.map((file) => ({
    filename: file.filename,
    status: file.status,
    additions: file.additions ?? 0,
    deletions: file.deletions ?? 0,
    changes: file.changes ?? (file.additions ?? 0) + (file.deletions ?? 0),
    patch: file.patch,
  }));
}

export async function getPRDiff(
  client: GitHubClient,
  owner: string,
  repo: string,
  pullNumber: number,
): Promise<string> {
  try {
    const response = await client.request("GET /repos/{owner}/{repo}/pulls/{pull_number}", {
      owner,
      repo,
      pull_number: pullNumber,
      headers: {
        accept: "application/vnd.github.v3.diff",
      },
    });
    return typeof response.data === "string" ? response.data : "";
  } catch {
    return "";
  }
}

export async function getIssueComments(
  client: GitHubClient,
  owner: string,
  repo: string,
  issueNumber: number,
): Promise<CommentContext[]> {
  const comments = await client.paginate(client.issues.listComments, {
    owner,
    repo,
    issue_number: issueNumber,
    per_page: 100,
  });
  return mapComments(comments);
}

export async function getRepoPolicyFiles(
  client: GitHubClient,
  owner: string,
  repo: string,
  paths: string[],
): Promise<Record<string, string>> {
  const result: Record<string, string> = {};

  for (const path of paths) {
    try {
      const response = await client.repos.getContent({ owner, repo, path });
      const data = response.data;
      if (!Array.isArray(data) && data.type === "file" && "content" in data && data.content) {
        result[path] = Buffer.from(data.content, "base64").toString("utf8");
      }
    } catch {
      // Missing policy files are normal.
    }
  }

  return result;
}

export async function fetchPullRequestForScoring(
  client: GitHubClient,
  ref: EventReference & { type: "pull_request" },
  config: AntipatternConfig,
): Promise<PullRequestScoreInput> {
  const [pull, changedFiles, diffText, comments, policyFiles] = await Promise.all([
    client.pulls.get({ owner: ref.owner, repo: ref.repo, pull_number: ref.number }),
    getPRFiles(client, ref.owner, ref.repo, ref.number),
    getPRDiff(client, ref.owner, ref.repo, ref.number),
    getIssueComments(client, ref.owner, ref.repo, ref.number),
    getRepoPolicyFiles(client, ref.owner, ref.repo, config.aiPolicy.policyFiles),
  ]);

  const pr = pull.data;
  const association = pr.author_association;

  return {
    target: {
      type: "pull_request",
      owner: ref.owner,
      repo: ref.repo,
      number: ref.number,
      sha: pr.head.sha,
    },
    title: pr.title ?? "",
    body: pr.body ?? "",
    labels: labelNames(pr.labels ?? []),
    author: pr.user?.login,
    authorAssociation: association,
    comments,
    manualCommand: ref.manualCommand,
    policyFiles,
    changedFiles,
    diffText,
    isFirstTimeContributor:
      association === "FIRST_TIME_CONTRIBUTOR" || association === "FIRST_TIMER",
  };
}

export async function fetchIssueForScoring(
  client: GitHubClient,
  ref: EventReference & { type: "issue" },
  config: AntipatternConfig,
): Promise<IssueScoreInput> {
  const [issue, comments, policyFiles] = await Promise.all([
    client.issues.get({ owner: ref.owner, repo: ref.repo, issue_number: ref.number }),
    getIssueComments(client, ref.owner, ref.repo, ref.number),
    getRepoPolicyFiles(client, ref.owner, ref.repo, config.aiPolicy.policyFiles),
  ]);

  return {
    target: {
      type: "issue",
      owner: ref.owner,
      repo: ref.repo,
      number: ref.number,
    },
    title: issue.data.title ?? "",
    body: issue.data.body ?? "",
    labels: labelNames(issue.data.labels ?? []),
    author: issue.data.user?.login,
    authorAssociation: issue.data.author_association,
    comments,
    manualCommand: ref.manualCommand,
    policyFiles,
  };
}

export async function fetchContributionForScoring(
  client: GitHubClient,
  ref: EventReference,
  config: AntipatternConfig,
): Promise<ScoreInput> {
  if (ref.type === "pull_request") return fetchPullRequestForScoring(client, ref, config);
  return fetchIssueForScoring(client, ref, config);
}

export async function postReportComment(
  client: GitHubClient,
  report: AntipatternReport,
): Promise<void> {
  await client.issues.createComment({
    owner: report.target.owner,
    repo: report.target.repo,
    issue_number: report.target.number,
    body: report.suggestedComment,
  });
}

export async function applySuggestedLabels(
  client: GitHubClient,
  report: AntipatternReport,
): Promise<void> {
  if (report.suggestedLabels.length === 0) return;
  await client.issues.addLabels({
    owner: report.target.owner,
    repo: report.target.repo,
    issue_number: report.target.number,
    labels: report.suggestedLabels,
  });
}

export async function createNeutralCheckRun(
  client: GitHubClient,
  report: AntipatternReport,
  config: AntipatternConfig,
): Promise<void> {
  if (report.target.type !== "pull_request" || !report.target.sha) return;
  const strictFailure = config.mode === "strict" && report.score < config.minScoreForPass;
  await client.checks.create({
    owner: report.target.owner,
    repo: report.target.repo,
    name: "antipattern review-readiness",
    head_sha: report.target.sha,
    status: "completed",
    conclusion: strictFailure ? "failure" : "neutral",
    output: {
      title: `antipattern score ${report.score}/100`,
      summary: report.summary,
      text: report.suggestedComment,
    },
  });
}
