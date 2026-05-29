import type { AntipatternConfig, Finding, IssueScoreInput, PullRequestScoreInput } from "../types.js";
export declare function issueTemplateFindings(input: IssueScoreInput, config: AntipatternConfig, relevantToBugOrSecurity: boolean): Finding[];
export declare function pullRequestTemplateFindings(input: PullRequestScoreInput, config: AntipatternConfig): Finding[];
export declare function isSourceFile(filename: string): boolean;
export declare function isTestFile(filename: string): boolean;
