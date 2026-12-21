# RHMS master development prompt

[Index](../AGENTS.md#document-index) · Related: [Project](PROJECT.md) · [Rules](RULES.md) · [Goals](GOALS.md) · [Tasks](TASKS.md) · [Testing](TESTING.md)

Copy the block below into your coding assistant at the repository root. It selects the next pending goal. To choose one yourself, replace "the next pending RHMS goal" with its ID.

```text
Implement the next pending RHMS goal in the current repository. Follow
AGENTS.md. Read docs/PROJECT.md, docs/RULES.md, docs/GOALS.md and docs/TASKS.md.
Find the matching acceptance case in docs/TESTING.md. Inspect existing code and
preserve unrelated changes. Verify prerequisites first.

Reuse the existing foundation. Use the document index in AGENTS.md to read the
architecture, database, API, design or security document the goal touches.

Use Khmer by default with English translations. Keep business decisions on
the server. Use synthetic data and local test services. Keep production
deployment, real notifications and real payments outside this coding run.

Implement the goal and run the relevant checks. Report which commands passed,
failed or could not run. Update docs/TASKS.md only for verified work. Record delivered
changes in docs/CHANGELOG.md. End with the next goal and any unresolved decisions.
```
