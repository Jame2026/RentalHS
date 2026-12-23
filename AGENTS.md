# RHMS coding agent instructions

Preserve unrelated work. Match the workflow to the request.

Next.js App Router serves the frontend. Express 5 serves the API and Auth.js. Register API routes in `src/backend/server/routes.ts` under the existing `/api` mount. Check [Architecture](docs/ARCHITECTURE.md) for request handling and [Setup](docs/setup.md) for running both processes.

## Document index

Read only the documents the request touches.

| Work | Read |
|---|---|
| Scope and technical baseline | [Project](docs/PROJECT.md), [Goals](docs/GOALS.md) |
| Resuming work or ending a session | [Handoff](docs/HANDOFF.md) |
| Choosing or finishing a goal | [Tasks](docs/TASKS.md), [Roadmap](docs/ROADMAP.md), [Testing](docs/TESTING.md) |
| Any code change | [Rules](docs/RULES.md), [Guardrails](docs/GUARDRAIL.md) |
| Long sessions, compaction and key decisions | [Context](docs/CONTEXT.md) |
| Fixed limits, known gaps and open decisions | [Constraints](docs/CONSTRAINTS.md) |
| Module structure and boundaries | [Architecture](docs/ARCHITECTURE.md) |
| Schema, migrations and balances | [Database](docs/DATABASE.md) |
| REST endpoints and errors | [API](docs/API.md) |
| Screens, typography and print | [Design](docs/DESIGN.md) |
| Permissions and private data | [Security](docs/SECURITY.md) |
| Rental operations and billing steps | [Workflow](docs/WORKFLOW.md) |
| Local setup, commands and upgrades | [Setup](docs/setup.md) |
| Reusable goal prompt | [Prompt](docs/PROMPT.md) |
| History and acceptance evidence | [Changelog](docs/CHANGELOG.md), [G01 evidence](docs/g01-verification.md), [G02 evidence](docs/g02-verification.md), [G03 evidence](docs/g03-verification.md), [G04 evidence](docs/g04-verification.md) |

## Small tasks

For questions, minor edits and isolated fixes, this section takes precedence over the full goal workflow and general completion checklist.

- Use existing context and inspect only relevant files. Skip roadmap selection, task tracking and changelog updates unless requested.
- Make the requested change and run the smallest useful check. Review the diff for text-only edits. Skip full builds, database runs and browser suites unless the change warrants them.
- Reuse passing results. Retry only when new evidence or a change justifies it. Keep replies brief and stop when the request is satisfied.

## Goal work

For full goals and broad changes, follow the workflow below. Read [PROJECT.md](docs/PROJECT.md), [RULES.md](docs/RULES.md) and the selected goal in [TASKS.md](docs/TASKS.md). Inspect existing changes before editing.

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
4. Review the diff for secrets, unrelated edits and missing translations. Update [CHANGELOG.md](docs/CHANGELOG.md) for delivered changes.
5. Return the goal ID, changed files, test evidence, open decisions and next pending task. Leave incomplete checkboxes open.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
