export declare const VERSION = "0.1.0";
export type ContributionType = "pull_request" | "issue";
export type RiskLevel = "low" | "medium" | "high" | "critical-review-burden";
export type FindingCategory = "evidence" | "diff-risk" | "security-claim" | "policy" | "maintainer-burden" | "quality-signal";
export type FindingSeverity = "info" | "low" | "medium" | "high";
export interface ReportTarget {
    type: ContributionType;
    owner: string;
    repo: string;
    number: number;
    sha?: string;
}
export interface Finding {
    id: string;
    category: FindingCategory;
    severity: FindingSeverity;
    title: string;
    detail: string;
    scoreImpact: number;
    suggestedAction: string;
}
export interface CodexPromptContext {
    safeSummary: string;
    diffSummary: string;
    evidenceGaps: string[];
    questionsForCodex: string[];
}
export interface AntipatternReport {
    version: "0.1.0";
    target: ReportTarget;
    score: number;
    riskLevel: RiskLevel;
    summary: string;
    findings: Finding[];
    suggestedLabels: string[];
    suggestedComment: string;
    shouldRunCodexSecondPass: boolean;
    codexPromptContext: CodexPromptContext;
}
export interface LabelsConfig {
    suggestOnly: boolean;
    needsRepro: string;
    needsTests: string;
    needsMaintainerTriage: string;
    possibleSpam: string;
    securityNeedsPoC: string;
}
export interface AntipatternConfig {
    mode: "comment-only" | "label-suggest" | "label-apply" | "check-only" | "strict";
    minScoreForPass: number;
    allowUnsafeExecution: boolean;
    codex: {
        enabled: boolean;
        mode: "never" | "threshold" | "manual" | "always";
        thresholdBelow: number;
        promptFile: string;
    };
    labels: LabelsConfig;
    issueTemplates: {
        requireReproduction: boolean;
        requireExpectedActual: boolean;
        requireEnvironment: boolean;
    };
    pullRequests: {
        requireLinkedIssue: boolean;
        requireTestsForSourceChanges: boolean;
        maxFilesChangedBeforeWarning: number;
        maxLinesChangedBeforeWarning: number;
        riskyPaths: string[];
    };
    securityReports: {
        requirePoC: boolean;
        requireImpact: boolean;
        requireScope: boolean;
        requireAffectedVersions: boolean;
        requireRemediationSuggestion: boolean;
        highSeverityWords: string[];
    };
    aiPolicy: {
        requireDisclosureIfRepoPolicyExists: boolean;
        policyFiles: string[];
        disclosurePhrases: string[];
    };
    privacy: {
        storeReports: boolean;
        redactSecrets: boolean;
    };
    output: {
        maxCommentLength: number;
        includeRawScoreBreakdown: boolean;
    };
}
export interface FileChange {
    filename: string;
    status?: string;
    additions: number;
    deletions: number;
    changes: number;
    patch?: string;
}
export interface CommentContext {
    body: string;
    authorAssociation?: string;
    author?: string;
    createdAt?: string;
}
export interface BaseScoreInput {
    target: ReportTarget;
    title: string;
    body: string;
    labels: string[];
    author?: string;
    authorAssociation?: string;
    comments?: CommentContext[];
    manualCommand?: boolean;
    policyFiles?: Record<string, string>;
    repositoryFiles?: string[];
    recentAuthorItemsCount?: number;
}
export interface PullRequestScoreInput extends BaseScoreInput {
    target: ReportTarget & {
        type: "pull_request";
    };
    changedFiles: FileChange[];
    diffText?: string;
    commitMessages?: string[];
    isFirstTimeContributor?: boolean;
}
export interface IssueScoreInput extends BaseScoreInput {
    target: ReportTarget & {
        type: "issue";
    };
}
export type ScoreInput = PullRequestScoreInput | IssueScoreInput;
export interface ScoreOptions {
    config: AntipatternConfig;
}
