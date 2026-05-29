import type { AntipatternConfig, Finding } from "../types.js";
export declare function isSecurityClaim(text: string, labels: string[], config: AntipatternConfig): boolean;
export declare function hasHighSeverityLanguage(text: string, config: AntipatternConfig): boolean;
export declare function securityClaimFindings(text: string, labels: string[], config: AntipatternConfig): Finding[];
