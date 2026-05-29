import { z } from "zod";
import type { AntipatternConfig, AntipatternReport, CodexPromptContext, Finding, ReportTarget } from "./types.js";
export declare const reportSchema: z.ZodObject<{
    version: z.ZodLiteral<"0.1.0">;
    target: z.ZodObject<{
        type: z.ZodEnum<["pull_request", "issue"]>;
        owner: z.ZodString;
        repo: z.ZodString;
        number: z.ZodNumber;
        sha: z.ZodOptional<z.ZodString>;
    }, "strip", z.ZodTypeAny, {
        number: number;
        owner: string;
        repo: string;
        type: "pull_request" | "issue";
        sha?: string | undefined;
    }, {
        number: number;
        owner: string;
        repo: string;
        type: "pull_request" | "issue";
        sha?: string | undefined;
    }>;
    score: z.ZodNumber;
    riskLevel: z.ZodEnum<["low", "medium", "high", "critical-review-burden"]>;
    summary: z.ZodString;
    findings: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        category: z.ZodEnum<["evidence", "diff-risk", "security-claim", "policy", "maintainer-burden", "quality-signal"]>;
        severity: z.ZodEnum<["info", "low", "medium", "high"]>;
        title: z.ZodString;
        detail: z.ZodString;
        scoreImpact: z.ZodNumber;
        suggestedAction: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        severity: "low" | "medium" | "high" | "info";
        title: string;
        id: string;
        category: "evidence" | "diff-risk" | "security-claim" | "policy" | "maintainer-burden" | "quality-signal";
        detail: string;
        scoreImpact: number;
        suggestedAction: string;
    }, {
        severity: "low" | "medium" | "high" | "info";
        title: string;
        id: string;
        category: "evidence" | "diff-risk" | "security-claim" | "policy" | "maintainer-burden" | "quality-signal";
        detail: string;
        scoreImpact: number;
        suggestedAction: string;
    }>, "many">;
    suggestedLabels: z.ZodArray<z.ZodString, "many">;
    suggestedComment: z.ZodString;
    shouldRunCodexSecondPass: z.ZodBoolean;
    codexPromptContext: z.ZodObject<{
        safeSummary: z.ZodString;
        diffSummary: z.ZodString;
        evidenceGaps: z.ZodArray<z.ZodString, "many">;
        questionsForCodex: z.ZodArray<z.ZodString, "many">;
    }, "strip", z.ZodTypeAny, {
        safeSummary: string;
        diffSummary: string;
        evidenceGaps: string[];
        questionsForCodex: string[];
    }, {
        safeSummary: string;
        diffSummary: string;
        evidenceGaps: string[];
        questionsForCodex: string[];
    }>;
}, "strip", z.ZodTypeAny, {
    score: number;
    summary: string;
    target: {
        number: number;
        owner: string;
        repo: string;
        type: "pull_request" | "issue";
        sha?: string | undefined;
    };
    version: "0.1.0";
    riskLevel: "low" | "medium" | "high" | "critical-review-burden";
    findings: {
        severity: "low" | "medium" | "high" | "info";
        title: string;
        id: string;
        category: "evidence" | "diff-risk" | "security-claim" | "policy" | "maintainer-burden" | "quality-signal";
        detail: string;
        scoreImpact: number;
        suggestedAction: string;
    }[];
    suggestedLabels: string[];
    suggestedComment: string;
    shouldRunCodexSecondPass: boolean;
    codexPromptContext: {
        safeSummary: string;
        diffSummary: string;
        evidenceGaps: string[];
        questionsForCodex: string[];
    };
}, {
    score: number;
    summary: string;
    target: {
        number: number;
        owner: string;
        repo: string;
        type: "pull_request" | "issue";
        sha?: string | undefined;
    };
    version: "0.1.0";
    riskLevel: "low" | "medium" | "high" | "critical-review-burden";
    findings: {
        severity: "low" | "medium" | "high" | "info";
        title: string;
        id: string;
        category: "evidence" | "diff-risk" | "security-claim" | "policy" | "maintainer-burden" | "quality-signal";
        detail: string;
        scoreImpact: number;
        suggestedAction: string;
    }[];
    suggestedLabels: string[];
    suggestedComment: string;
    shouldRunCodexSecondPass: boolean;
    codexPromptContext: {
        safeSummary: string;
        diffSummary: string;
        evidenceGaps: string[];
        questionsForCodex: string[];
    };
}>;
export declare function shouldRunCodexSecondPass(score: number, config: AntipatternConfig, manualCommand?: boolean): boolean;
export declare function createReport(params: {
    target: ReportTarget;
    rawScore: number;
    summary: string;
    findings: Finding[];
    suggestedLabels: string[];
    codexPromptContext: CodexPromptContext;
    config: AntipatternConfig;
    manualCommand?: boolean;
}): AntipatternReport;
export declare function writeReport(report: AntipatternReport, path: string): void;
