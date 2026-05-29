# antipattern

Review anti-patterns before they become maintainer toil.

antipattern is a GitHub Action and CLI that scores issues and pull requests for review-readiness, evidence quality, scope discipline, risky changes, and maintainer burden. It is not an AI detector and does not accuse contributors of using AI.

## What It Produces

- Numeric score from `0` to `100`.
- Risk level: `low`, `medium`, `high`, or `critical-review-burden`.
- Concise GitHub comment for maintainers and contributors.
- Machine-readable JSON report.
- Suggested labels, without applying them by default.
- Optional neutral check-run output.

## Install

```yaml
name: antipattern

on:
  pull_request:
    types: [opened, synchronize, reopened, edited]
  issues:
    types: [opened, edited, reopened]
  issue_comment:
    types: [created]

permissions:
  contents: read
  pull-requests: write
  issues: write

jobs:
  antipattern:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: cowboycodr/antipattern@v0
        with:
          github-token: ${{ github.token }}
          config-path: .antipattern.yml
```

Copy `examples/antipattern.yml` to `.antipattern.yml` to customize thresholds, risky paths, labels, and optional Codex second-pass behavior.

## Comment-Only Mode

`comment-only` is the default. antipattern reads metadata and diffs, writes a JSON report, and posts a respectful comment. It does not block merges or apply labels.

```yaml
mode: comment-only
labels:
  suggestOnly: true
privacy:
  storeReports: false
  redactSecrets: true
```

## Manual Review Mode

The Action listens for `issue_comment` events and only reruns when a comment includes:

```text
/antipattern review
/antipattern rerun
```

Use the same workflow trigger shown above. antipattern ignores other comments.

## Optional Codex Second Pass

antipattern can decide when a second pass is warranted and emits safe prompt context in the JSON report. The prompt lives at `.github/codex/prompts/antipattern-codex-review.md`.

Basic workflow shape:

```yaml
name: antipattern Codex second pass

on:
  pull_request:
    types: [opened, synchronize, reopened, edited]
  issue_comment:
    types: [created]

permissions:
  contents: read

jobs:
  analyze:
    runs-on: ubuntu-latest
    if: github.event_name == 'pull_request' || (github.event_name == 'issue_comment' && github.event.issue.pull_request && (contains(github.event.comment.body, '/antipattern review') || contains(github.event.comment.body, '/antipattern rerun')))
    permissions:
      contents: read
    env:
      PR_NUMBER: ${{ github.event.pull_request.number || github.event.issue.number }}
    steps:
      - uses: actions/checkout@v4
        with:
          ref: refs/pull/${{ env.PR_NUMBER }}/merge
          persist-credentials: false
      - uses: cowboycodr/antipattern@v0
        id: antipattern
        with:
          github-token: ${{ github.token }}
          dry-run: "true"
          report-path: antipattern-report.json
      - uses: openai/codex-action@v1
        if: ${{ steps.antipattern.outputs.should-run-codex-second-pass == 'true' }}
        with:
          openai-api-key: ${{ secrets.OPENAI_API_KEY }}
          prompt-file: .github/codex/prompts/antipattern-codex-review.md
          output-file: codex-antipattern.json
          sandbox: read-only

  post-comment:
    needs: analyze
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
      issues: write
    steps:
      - run: echo "Post sanitized antipattern/Codex output here."
```

For ChatGPT Business or Enterprise runner setups, use a trusted runner with a scoped `CODEX_ACCESS_TOKEN` instead of `OPENAI_API_KEY`, authenticate Codex before the analysis step, and keep comment posting in a separate job with only `pull-requests: write` and `issues: write`.

Security rules for Codex second pass:

- Use `pull_request`, not `pull_request_target`, for untrusted PR analysis.
- Do not run arbitrary code from untrusted pull requests.
- Checkout the merge or head ref with `persist-credentials: false`.
- Sanitize PR body, issue body, comments, commit messages, and diff text before passing to Codex.
- Cap prompt input size and redact secrets or high-entropy tokens.
- Never expose API keys in logs.

## CLI

Build first:

```bash
npm install
npm run build
```

Score local event fixtures:

```bash
antipattern score --event examples/sample-pr-event.json --repo .
antipattern score --event examples/sample-issue-event.json --repo . --comment
```

Score live GitHub targets:

```bash
GITHUB_TOKEN=ghp_xxx antipattern score-pr --owner OWNER --repo REPO --pr NUMBER
GITHUB_TOKEN=ghp_xxx antipattern score-issue --owner OWNER --repo REPO --issue NUMBER
```

## Configuration

antipattern loads `.antipattern.yml` or `antipattern.config.json`.

Important defaults:

- `mode: comment-only`
- `allowUnsafeExecution: false`
- `labels.suggestOnly: true`
- `privacy.storeReports: false`
- `privacy.redactSecrets: true`
- check runs are not created unless `mode` is `check-only` or `strict`

## Security Notes

antipattern's default mode uses metadata, text, labels, changed files, and diffs only. It never runs `npm install`, `pip install`, build scripts, tests, or arbitrary repository commands from untrusted PRs by default.

`pull_request_target` is dangerous when paired with checkout or execution of untrusted PR code because it can expose privileged tokens and secrets to attacker-controlled changes. Prefer `pull_request` for analysis and keep write operations in a separate constrained job.

See `docs/security.md` for the full security model.

## Monetization Path

The Action is the OSS wedge. A hosted product can add:

- GitHub App installation flow.
- Multi-repo dashboard and org-level policy templates.
- Contributor and reporter history within installed repos.
- Slack notifications and security triage queue.
- Maintainer response templates.
- Analytics for missing evidence, high-risk paths, repeat low-readiness reporters, and estimated time saved.
- Paid private repos, org dashboards, and security triage mode.

See `docs/hosted-saas-roadmap.md`.

## Development

```bash
npm install
npm test
npm run build
npm run lint
```

The scoring engine is deterministic and independent from GitHub I/O. GitHub API reads live in `src/github.ts`; scoring lives in `src/scoring/*`.
