import { scoreIssue } from "./issue.js";
import { scorePullRequest } from "./pr.js";
export function scoreContribution(input, config) {
    if ("changedFiles" in input)
        return scorePullRequest(input, config);
    return scoreIssue(input, config);
}
//# sourceMappingURL=index.js.map