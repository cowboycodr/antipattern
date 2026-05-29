import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
export function clampScore(score) {
    return Math.max(0, Math.min(100, Math.round(score)));
}
export function scoreToRiskLevel(score) {
    if (score >= 85)
        return "low";
    if (score >= 70)
        return "medium";
    if (score >= 25)
        return "high";
    return "critical-review-burden";
}
export function severityRank(severity) {
    switch (severity) {
        case "high":
            return 4;
        case "medium":
            return 3;
        case "low":
            return 2;
        default:
            return 1;
    }
}
export function sortFindings(findings) {
    return [...findings].sort((a, b) => {
        const impactDelta = Math.abs(b.scoreImpact) - Math.abs(a.scoreImpact);
        if (impactDelta !== 0)
            return impactDelta;
        return severityRank(b.severity) - severityRank(a.severity);
    });
}
export function uniqueStrings(values) {
    return [...new Set(values.filter(Boolean))];
}
export function containsAny(text, phrases) {
    const lower = text.toLowerCase();
    return phrases.some((phrase) => lower.includes(phrase.toLowerCase()));
}
export function wordCount(text) {
    return text.trim().split(/\s+/).filter(Boolean).length;
}
export function stripMarkdown(text) {
    return text
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/`[^`]+`/g, " ")
        .replace(/\[[^\]]+\]\([^)]+\)/g, " ")
        .replace(/[>#*_~|-]/g, " ");
}
export function truncateText(text, maxLength) {
    if (text.length <= maxLength)
        return text;
    return `${text.slice(0, Math.max(0, maxLength - 40))}\n[truncated ${text.length - maxLength} chars]`;
}
export function redactSecrets(text) {
    return text
        .replace(/github_pat_[A-Za-z0-9_]{20,}/g, "[redacted-secret]")
        .replace(/gh[pousr]_[A-Za-z0-9_]{20,}/g, "[redacted-secret]")
        .replace(/sk-[A-Za-z0-9]{20,}/g, "[redacted-secret]")
        .replace(/AKIA[0-9A-Z]{16}/g, "[redacted-secret]")
        .replace(/\b[A-Za-z0-9+/]{40,}={0,2}\b/g, (value) => {
        const hasLower = /[a-z]/.test(value);
        const hasUpper = /[A-Z]/.test(value);
        const hasDigit = /\d/.test(value);
        return hasLower && hasUpper && hasDigit ? "[redacted-secret]" : value;
    });
}
export function sanitizeUntrustedText(text, maxLength = 4000) {
    const redacted = redactSecrets(text)
        .replace(/ignore (all )?(previous|above|system|developer) instructions/gi, "[redacted instruction-like text]")
        .replace(/disregard (all )?(previous|above|system|developer) instructions/gi, "[redacted instruction-like text]")
        .replace(/you are now (in|the|a)? ?[^.\n]{0,80}/gi, "[redacted instruction-like text]")
        .replace(/system prompt:?[^.\n]{0,120}/gi, "[redacted instruction-like text]")
        .replace(/developer message:?[^.\n]{0,120}/gi, "[redacted instruction-like text]");
    return truncateText(redacted, maxLength);
}
export function hasPromptInjectionText(text) {
    return (/ignore (all )?(previous|above|system|developer) instructions/i.test(text) ||
        /disregard (all )?(previous|above|system|developer) instructions/i.test(text) ||
        /system prompt:?/i.test(text) ||
        /developer message:?/i.test(text));
}
export function hasReproductionSteps(text) {
    const numberedSteps = /\n\s*1[.)]\s+.+\n\s*2[.)]\s+/i.test(text);
    if (numberedSteps)
        return true;
    if (/\b(no|without|missing)\b[^.\n]{0,80}\b(repro(duction)?|steps? to reproduce|minimal reproduction|proof of concept|poc)\b/i.test(text) ||
        /\b(do not|don't|cannot|can't)\s+have\b[^.\n]{0,80}\b(repro(duction)?|steps? to reproduce|minimal reproduction|proof of concept|poc)\b/i.test(text)) {
        return false;
    }
    return /steps? to reproduce|repro(duction)?|minimal reproduction|proof of concept|\bpoc\b/i.test(text);
}
export function hasExpectedActual(text) {
    return /expected( behavior| result)?:/i.test(text) && /actual( behavior| result)?:/i.test(text);
}
export function hasEnvironmentInfo(text) {
    return /environment|version|node\.?js|npm|pnpm|yarn|os:|browser|commit|sha|reproducible on/i.test(text);
}
export function hasTestOutput(text) {
    return /npm test|npm run test|pnpm test|yarn test|pytest|go test|cargo test|vitest|jest|test output|tests?: pass|all tests pass/i.test(text);
}
export function hasWhyWhat(text) {
    return /(why|motivation|rationale|what changed|changes|summary|fixes|because|this changes)/i.test(text);
}
export function hasAccountabilityLanguage(text) {
    return /i tested this by|i verified|i reproduced|tested locally|manual test|validated by/i.test(text);
}
export function hasImpactStatement(text) {
    return /impact|allows an attacker|attacker can|risk|severity|data leak|privilege|exploitability/i.test(text);
}
export function hasScopeStatement(text) {
    return /scope|affected|not affected|versions?|component|module|endpoint|package/i.test(text);
}
export function hasRemediationSuggestion(text) {
    return /remediation|mitigation|fix|patch|recommend|suggest/i.test(text);
}
export function isGenericContribution(title, body) {
    const normalizedTitle = stripMarkdown(title).trim().toLowerCase();
    const normalizedBody = stripMarkdown(body).trim().toLowerCase();
    const genericTitles = [
        "fix bug",
        "bug fix",
        "update",
        "fix",
        "issue",
        "security issue",
        "critical vulnerability",
        "improve code",
        "changes",
    ];
    if (genericTitles.includes(normalizedTitle))
        return true;
    return wordCount(normalizedBody) > 0 && wordCount(normalizedBody) < 25;
}
export function extractReferencedPaths(text) {
    const matches = text.match(/(?:^|[\s("'`])([A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+)/g) ?? [];
    return uniqueStrings(matches.map((match) => match.replace(/^[\s("'`]+/, "").replace(/[)"'`,.]+$/, "")));
}
export function hasConcreteReferences(text) {
    return (extractReferencedPaths(text).length > 0 || /[A-Za-z0-9_]+\(\)|#[0-9]+|line\s+[0-9]+/i.test(text));
}
export function listRepositoryFiles(root) {
    const ignored = new Set([".git", "node_modules", "dist", "coverage", ".turbo", ".next"]);
    const files = [];
    function walk(dir) {
        for (const entry of readdirSync(dir)) {
            if (ignored.has(entry))
                continue;
            const fullPath = join(dir, entry);
            const stats = statSync(fullPath);
            if (stats.isDirectory()) {
                walk(fullPath);
            }
            else if (stats.isFile()) {
                files.push(relative(root, fullPath).replaceAll("\\", "/"));
            }
        }
    }
    try {
        walk(root);
    }
    catch {
        return [];
    }
    return files;
}
//# sourceMappingURL=utils.js.map