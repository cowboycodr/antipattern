# Scoring

antipattern scores review-readiness, not author intent.

Base score is `100`. Findings add or subtract points. The final score is clamped to `0..100`.

## Risk Levels

- `85-100`: low review burden
- `70-84`: acceptable, skim recommended
- `25-69`: high review burden or needs contributor follow-up before deep review
- `0-24`: critical review burden / likely not review-ready

The JSON schema uses `low`, `medium`, `high`, and `critical-review-burden`.

## Evidence Gaps

- Missing reproduction steps in bug/security issue: `-20`
- Missing expected vs actual behavior: `-10`
- Missing environment/version info when relevant: `-10`
- Security claim with no working PoC/repro: `-30`
- Security claim with no impact statement: `-15`
- High-severity language without evidence: `-15`
- No test command/output for PR touching source files: `-15`
- PR does not explain why or what changed: `-10`
- Ignored repository issue/PR template: `-10`

## Diff Risk

- More files than configured threshold: `-10`
- More lines than configured threshold: `-10`
- Risky paths: `-5` to `-25`
- Lockfile changed without manifest change: `-15`
- Manifest changed without lockfile change in a lockfile project: `-10`
- Workflow changed by first-time contributor: `-20`
- Auth/security/crypto/permission code changed without tests: `-25`
- Migration/schema change without rollback or test notes: `-15`
- Large generated-looking diff without explanation: `-10`

## Maintainer Burden

- Very generic title/body: `-10`
- Many claims without file/function references: `-10`
- Claims reference files that do not exist in the repository snapshot: `-20`
- Repeated issue/PR content from same author, if detectable: `-10`
- Multiple unrelated changes in one PR: `-15`
- Missing linked issue for configured medium/large feature PRs: `-5`

## Quality Signals

- Clear reproduction steps: `+10`
- Test output included: `+10`
- Minimal focused diff: `+10`
- Failing test or regression test included: `+15`
- Clear threat model or exploitability explanation: `+15`
- Accountability language such as "I tested this by": `+5`
- Maintainer-requested follow-up present: `+10`

Positive signals never raise the score above `100`.
