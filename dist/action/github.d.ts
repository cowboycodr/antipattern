import { Octokit } from "@octokit/rest";
import type { AntipatternConfig, AntipatternReport, CommentContext, FileChange, IssueScoreInput, PullRequestScoreInput, ScoreInput } from "./types.js";
export type GitHubClient = InstanceType<typeof Octokit>;
interface BaseEventReference {
    owner: string;
    repo: string;
    number: number;
    manualCommand?: boolean;
}
export type EventReference = (BaseEventReference & {
    type: "pull_request";
}) | (BaseEventReference & {
    type: "issue";
});
export interface SkippedEvent {
    skipReason: string;
}
export declare function createGitHubClient(token: string): GitHubClient;
export declare function parseAntipatternCommand(body: string | undefined): "review" | "rerun" | undefined;
export declare function eventReferenceFromPayload(eventName: string, payload: Record<string, unknown>): EventReference | SkippedEvent;
export declare function getPRFiles(client: GitHubClient, owner: string, repo: string, pullNumber: number): Promise<FileChange[]>;
export declare function getPRDiff(client: GitHubClient, owner: string, repo: string, pullNumber: number): Promise<string>;
export declare function getIssueComments(client: GitHubClient, owner: string, repo: string, issueNumber: number): Promise<CommentContext[]>;
export declare function getRepoPolicyFiles(client: GitHubClient, owner: string, repo: string, paths: string[]): Promise<Record<string, string>>;
export declare function fetchPullRequestForScoring(client: GitHubClient, ref: EventReference & {
    type: "pull_request";
}, config: AntipatternConfig): Promise<PullRequestScoreInput>;
export declare function fetchIssueForScoring(client: GitHubClient, ref: EventReference & {
    type: "issue";
}, config: AntipatternConfig): Promise<IssueScoreInput>;
export declare function fetchContributionForScoring(client: GitHubClient, ref: EventReference, config: AntipatternConfig): Promise<ScoreInput>;
export declare function postReportComment(client: GitHubClient, report: AntipatternReport): Promise<void>;
export declare function applySuggestedLabels(client: GitHubClient, report: AntipatternReport): Promise<void>;
export declare function createNeutralCheckRun(client: GitHubClient, report: AntipatternReport, config: AntipatternConfig): Promise<void>;
export {};
