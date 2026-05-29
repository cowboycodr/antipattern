# Hosted SaaS Roadmap

The MVP is a GitHub Action and CLI. A hosted antipattern product can evolve from that base without changing the scoring philosophy.

## Product Surface

- GitHub App installation flow.
- Multi-repo dashboard.
- Org-level policy templates.
- Contributor and reporter history within installed repos.
- Slack notifications.
- Security report triage queue.
- Maintainer response templates.

## Analytics

- Submissions flagged.
- Maintainer time saved estimate.
- Top missing evidence fields.
- High-risk path changes.
- Repeat low-readiness reporters within installed repos.
- Label and response outcomes.

## Billing

- Free for public OSS repositories.
- Paid private repositories.
- Paid organization dashboard.
- Paid security triage mode.
- Optional enterprise controls for retention, audit logs, and custom policies.

## Privacy

- Store minimal metadata by default.
- Do not store code unless a customer explicitly enables it.
- Redact secrets before persistence.
- Configurable retention windows.
- Export and delete data on request.
- Separate raw event ingestion from derived analytics when possible.

## Implementation Milestones

1. GitHub App with least-privilege install permissions.
2. Queue-based webhook ingestion and deterministic scoring workers.
3. Policy template management by org/repo.
4. Dashboard for triage and analytics.
5. Slack and maintainer response integrations.
6. Security report triage queue with private routing.
7. Billing, retention controls, and enterprise audit features.
