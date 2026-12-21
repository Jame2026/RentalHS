# Rental House Management System (RHMS)

[Index](../AGENTS.md#document-index) · Related: [Goals](GOALS.md) · [Roadmap](ROADMAP.md) · [Tasks](TASKS.md) · [Architecture](ARCHITECTURE.md) · [Rules](RULES.md) · [Setup](setup.md)

**ប្រព័ន្ធគ្រប់គ្រងផ្ទះជួល** · Cambodia · Planning baseline

An owner should be able to open a room record, see who occupies it, explain every charge in Khmer or English and reconcile the balance against receipts. Managers work within assigned properties. Staff handle permitted daily tasks.

## First release

1. Set up a property, floors, rooms, prices and staff access.
2. Register occupants, sign the contract, record the deposit and check in.
3. Enter monthly readings, review itemized charges and issue a printable invoice.
4. Collect installments, issue receipts and reconcile expenses and collections.
5. Settle the final bill and deposit, check out and return the room to inventory.

Include account recovery, audit history, exports and tested restoration. Later releases add maintenance requests, automated reminders, Telegram, KHQR and a personal tenant portal.

## Technical baseline

Run the Next.js App Router frontend and Express 5 API as separate Node.js processes in one TypeScript repository. Server Components load private data over HTTP from Express. Browser requests use same-origin API paths. Express handles authentication, business rules and PostgreSQL access through Prisma.

Use strict TypeScript, pnpm, React, Auth.js, next-intl, Zod, React Hook Form, TanStack Query for interactive data, Recharts, Pino, Vitest and Playwright. Build with Tailwind CSS, daisyUI and Heroicons. Use Kantumruy Pro for Khmer and Aptos Regular and SemiBold for English.

## Decisions before live billing

Proposed defaults are USD with KHR available, one currency per invoice and manual review before issue. Confirm rate sources, rounding, mid-month proration, due dates, late fees and deposit deductions with the owner. Keep unapproved automatic fees off. Review contract wording and arrange permitted font files before launch.

## Start here

Read [GOALS.md](GOALS.md) for scope and [ROADMAP.md](ROADMAP.md) for sequence. Pick the first pending item in [TASKS.md](TASKS.md). Use [AGENTS.md](../AGENTS.md) to guide implementation and [TESTING.md](TESTING.md) to verify it.
