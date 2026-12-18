# RHMS coding agent instructions

Preserve unrelated work. Match the workflow to the request.

## Small tasks

For questions, minor edits and isolated fixes, this section takes precedence over the full goal workflow and general completion checklist.

- Use existing context and inspect only relevant files. Skip roadmap selection, task tracking and changelog updates unless requested.
- Make the requested change and run the smallest useful check. Review the diff for text-only edits. Skip full builds, database runs and browser suites unless the change warrants them.
- Reuse passing results. Retry only when new evidence or a change justifies it. Keep replies brief and stop when the request is satisfied.

## Goal work

For full goals and broad changes, follow the workflow below. Read [PROJECT.md](PROJECT.md), [RULES.md](RULES.md) and the selected goal in [TASKS.md](TASKS.md). Inspect existing changes before editing.

## Responsibilities

| Area | Work | Evidence |
|---|---|---|
| Planning | Select the earliest unblocked goal and identify dependencies | Goal ID and acceptance scenario |
| Data | Model scoped records, constraints and migrations | Empty and populated database checks |
| Backend | Implement policies, services and HTTP adapters | Success, denial and retry tests |
| Frontend | Build accessible forms and both locales | Desktop and mobile walkthrough |
| QA | Reproduce edge cases with synthetic fixtures | Commands and results |
| Documentation | Update affected contracts, tasks and history | Links to changed files |

One developer can perform all responsibilities. Keep each change focused on the selected goal.

## Working agreement

1. Read the relevant design, database or API document. Describe assumptions that affect stored data or balances.
2. Write a failing example or reproducible acceptance check. Implement the smallest complete change covering that behavior.
3. Inspect package scripts before running checks. Report missing dependencies and skipped checks accurately.
4. Review the diff for secrets, unrelated edits and missing translations. Update [CHANGELOG.md](CHANGELOG.md) for delivered changes.
5. Return the goal ID, changed files, test evidence, open decisions and next pending task. Leave incomplete checkboxes open.
