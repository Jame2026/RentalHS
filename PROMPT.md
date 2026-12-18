# RHMS master development prompt

Copy the block below into your coding assistant with these Markdown files at the repository root. Replace G01 with another goal when ready.

```text
Implement RHMS goal G01 in the current repository. Read AGENTS.md, PROJECT.md,
RULES.md, GOALS.md and TASKS.md. Find the matching acceptance case in TESTING.md.
Inspect existing code and preserve unrelated changes. Verify prerequisites first.

For G01, initialize a pnpm Next.js App Router project with strict TypeScript.
Keep existing Markdown files. Set up Tailwind CSS, daisyUI, Heroicons, Prisma,
PostgreSQL, linting, formatting, a test runner, a CI workflow and .env.example.
Create src/app, src/frontend, src/backend and src/shared as described in
ARCHITECTURE.md. Document local startup and the test database setup.
For later goals, reuse the foundation and follow the selected task instead.

Use Khmer by default with English translations. Keep business decisions on
the server. Use synthetic data and local test services. Keep production
deployment, real notifications and real payments outside this coding run.

Implement the goal and run the relevant checks. Report which commands passed,
failed or could not run. Update TASKS.md only for verified work. Record delivered
changes in CHANGELOG.md. End with the next goal and any unresolved decisions.
```
