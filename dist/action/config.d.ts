import type { AntipatternConfig } from "./types.js";
export declare const DEFAULT_CONFIG: AntipatternConfig;
export declare function parseConfig(value: unknown): AntipatternConfig;
export declare function findConfigPath(repoPath: string, explicitPath?: string): string | undefined;
export declare function loadConfig(repoPath?: string, explicitPath?: string): AntipatternConfig;
