import { uniqueStrings } from "./utils.js";
export function suggestedLabelsFromFindings(findings, config) {
    const labels = [];
    for (const finding of findings) {
        if (finding.id.includes("missing-repro"))
            labels.push(config.labels.needsRepro);
        if (finding.id.includes("missing-tests"))
            labels.push(config.labels.needsTests);
        if (finding.category === "security-claim" && finding.id.includes("missing-poc")) {
            labels.push(config.labels.securityNeedsPoC);
        }
        if (finding.category === "maintainer-burden" && finding.scoreImpact <= -15) {
            labels.push(config.labels.needsMaintainerTriage);
        }
        if (finding.id.includes("repeated-author-content"))
            labels.push(config.labels.possibleSpam);
    }
    if (findings.some((finding) => finding.scoreImpact <= -25)) {
        labels.push(config.labels.needsMaintainerTriage);
    }
    return uniqueStrings(labels);
}
//# sourceMappingURL=labels.js.map