# RHMS setup

[Index](../AGENTS.md#document-index) · Related: [Project](PROJECT.md) · [Database](DATABASE.md) · [Security](SECURITY.md) · [Testing](TESTING.md)

## Local demo

Use Node.js 24 and pnpm 12.26.0. The Express scripts load `.env` explicitly. If it is missing, copy `.env.example` to `.env`. Keep existing settings intact. For synthetic data use `DEMO_MODE=true` and `AUTH_URL=http://localhost:5173`.

In the first terminal, install dependencies and start Express from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm pdf:install
pnpm dev:api
```

In a second terminal, start Next.js from the same directory.

```sh
pnpm dev
```

Check [Express directly](http://127.0.0.1:5000/api/health) and [through Next.js](http://localhost:5173/api/health). Both should return `{"status":"ok"}`. If only the direct check works, check the Next.js rewrite target. Open [Khmer](http://localhost:5173/km/dashboard) or [English](http://localhost:5173/en/dashboard). Demo edits reset on reload. Use the owner setup below for persistent records.

## Server configuration and deployment

| Setting | Used by | Local default or example |
|---|---|---|
| `API_HOST` and `API_PORT` | Express listener | `127.0.0.1` and `5000` |
| `API_URL` | Next.js rewrite destination, without an `/api` suffix | `http://127.0.0.1:5000` |
| `AUTH_URL` | Public application origin for authentication and origin checks | `http://localhost:5173` |

Set `API_URL` before `pnpm build` and at Next.js runtime to the same trusted Express address. Rebuild when the rewrite destination changes. Server-rendered pages forward cookies to this address. Keep Express behind a trusted proxy on a private network. Configure the database, `AUTH_SECRET`, public HTTPS `AUTH_URL` and `DEMO_MODE=false` on Express. Start Express before opening the frontend, including for the local demo.

Run `pnpm start:api` and `pnpm start` as separate services. Set `NODE_ENV=production` for Express. The API runs TypeScript directly, so include the backend source, `.env`, generated Prisma client and `tsx` (currently a dev dependency) on the API host. Verify both health URLs using the deployed origins.

## Development checks

- `pnpm format` applies Prettier to source and configuration. `pnpm format:check` checks without writing. Generated files, migrations, the lockfile and Markdown are excluded.
- `pnpm lint` and `pnpm typecheck` run ESLint and TypeScript.
- `pnpm test` runs Vitest once. `pnpm test:watch` reruns unit tests as files change.
- `pnpm test:api` starts Express directly on loopback ports 3247 (demo) and 3248 (signed out). It needs no Next.js build or running development server.
- Run `pnpm build` before `pnpm test:e2e`. The page tests use Next.js for the UI and Express for API and print routes on ports 3147 (demo) and 3148 (signed out).
- `pnpm test:all` runs Vitest, the production build, PostgreSQL integration and all Playwright projects. Start Docker first. The database test uses an ephemeral PostgreSQL 16 container independent of your configured database.
- Run `pnpm build` and install Playwright Chromium before running `pnpm test:db` separately. The G02 check starts the built app on port 3149 and a temporary loopback mail receiver.

## Owner setup

1. Create `.env` from `.env.example` if needed and set `DEMO_MODE=false`.
2. Set DB_HOST, DB_PORT, DB_NAME (for example `RentalHS`), DB_USER and DB_PASSWORD for a dedicated PostgreSQL database. The login must exist in PostgreSQL and have permission to create tables for migrations. Keep the password in the ignored .env file. A complete DATABASE_URL takes precedence over these fields. Follow the relevant migration steps below.
3. Set AUTH_SECRET to a random secret generated with pnpm exec node -p "require('crypto').randomBytes(32).toString('hex')".
4. For GitHub access, register a GitHub OAuth app with callback http://localhost:5173/api/auth/callback/github and set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET. Set OWNER_GITHUB_ID to the numeric GitHub user ID of the permitted owner. Rotate AUTH_SECRET when changing owners to invalidate prior sessions.
5. Start or restart both `pnpm dev:api` and `pnpm dev`, then sign in through Next.js. Use the actual HTTPS origin for deployed callbacks. Keep demo mode private since it allows anonymous PDF generation.

PDF generation requires a Node.js host with Playwright Chromium and the regular WOFF2 files from src/frontend/fonts available at runtime. Kantumruy Pro is bundled. Aptos is optional and uses the server's installed face or a fallback when its file is absent. Run pnpm pdf:install on the host. For Linux containers install Chromium system dependencies as well.

## Password access

The PostgreSQL login is separate from application accounts. The seed leaves the owner without a password. For password access, an administrator must first verify the owner's email and provision its lowercase address and verification timestamp on `default-owner`. Use Forgot password to set the initial password. Any active account may sign in, but it sees only the properties where it holds a membership. The migration gives each property owner an owner membership. No super administrator is granted by default.

To set the owner's sign-in details locally without mail delivery, stop `pnpm dev`, run `pnpm db:generate` and `pnpm db:migrate`, then run `pnpm owner:setup --email <address> --phone <number>` in an interactive terminal. It asks for the password and a confirmation without echoing either. It stores the email as verified, keeps the phone as text and grants the super administrator role. It also ends existing owner sessions and reset links. Set DEMO_MODE=false before signing in.

Set AUTH_URL to the exact application origin. Forgot password emails its link through the SMTP settings under [Files and email](#files-and-email). To use a mail service instead, configure RECOVERY_DELIVERY_URL with a trusted HTTPS mail service and RECOVERY_DELIVERY_SECRET with its bearer secret. The service receives a JSON POST containing `email`, `token` and `expires`. Send a link to `/en/reset-password#token=<token>` or `/km/reset-password#token=<token>` on the application origin. Keep the token out of logs. Links expire after 15 minutes. Without either configuration the request still returns 202, sends nothing and logs an error.

## Restricted database login

Optional. It makes PostgreSQL enforce [row-level security](DATABASE.md#row-level-security) on signed-in requests.

1. Run `pnpm db:migrate` with the owner login.
2. Run `psql -d <database> -f prisma/sql/app-role.sql` with the same login that runs migrations, so later tables are granted too. It needs permission to create roles.
3. In `psql`, run `\password rhms_app`.
4. Set `DATABASE_APP_URL=postgresql://rhms_app:<password>@<host>:<port>/<database>` in the ignored `.env` file and restart the API. Keep the owner settings; public pages, sign-in and jobs still use them.

To switch back, remove `DATABASE_APP_URL` and restart.

## Files and email

Login page pictures are stored in MinIO. Set MINIO_ENDPOINT, MINIO_BUCKET, MINIO_ACCESS_KEY and MINIO_SECRET_KEY in .env, then run `pnpm storage:setup` once to let visitors read `public/` in that bucket. MINIO_PUBLIC_URL is the address visitors use, ending in the bucket name; a website on HTTPS needs an HTTPS address here. Without these settings the page works with its built-in pictures, but uploads fail.

Signed agreements are saved in STORAGE_DIR, by default `storage/`, which Git ignores. Back it up together with the database: neither is complete alone. Use a persistent folder on a deployed host.

To email agreements set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD and SMTP_FROM in .env, then restart. Connections other than localhost must use TLS. Until then the Email button is disabled.

The same SMTP settings send user invitations, email-change confirmations and administrator password-reset links. Their links use AUTH_URL. Public sign-up needs SMTP as well, and stays closed without it. To try it locally, run a mail catcher such as Mailpit (`docker run -d -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit`), set SMTP_HOST=localhost, SMTP_PORT=1025 and SMTP_FROM, restart the API, and read the mail at http://localhost:8025. Without SMTP, the Users page shows each link once for the administrator to copy and pass on.

## Google and Apple sign-in

Both are optional. Without credentials the buttons say that the option is not set up; hide them in Settings → Login Page Customization. Restart the API after changing these values.

- Google: create an OAuth client with callback `<AUTH_URL>/api/auth/callback/google`. Set AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET.
- Apple: create a Services ID with callback `<AUTH_URL>/api/auth/callback/apple`. Set AUTH_APPLE_ID, and AUTH_APPLE_SECRET to the signed client secret, which expires after at most six months. Apple needs a public https address, not localhost.

## Client address

Express records the address of each successful sign-in. It trusts the X-Forwarded-For header only from the proxy named in TRUST_PROXY. The default, `loopback`, trusts only the Next.js server on the same machine, which forwards browser requests. Behind a load balancer, set TRUST_PROXY to its hop count (for example `2`) or its address range. Never set it to `true`, because any client could then choose its own address.

## API docs

Outside production, open [Swagger UI](http://localhost:5173/api/v1/docs) for the G02 authentication endpoints. The raw OpenAPI 3.1 document is at `/api/v1/docs/openapi.json`. Production returns 404 for these routes unless `API_DOCS=true`. Set `API_DOCS=false` to turn them off everywhere.

Open the docs on the same origin as AUTH_URL, or the Origin check rejects the account endpoints with 403. Demo mode rejects them as well. To try the disable endpoint, call `GET /api/auth/csrf`, then sign in with `POST /api/auth/callback/credentials` using that token. The browser then sends the session cookie. Use synthetic accounts only.

## Empty database

Use Node.js 24 and run these commands from the repository root.

```sh
pnpm db:generate
pnpm db:migrate
pnpm db:seed
```

The migrations create a default owner, property and floor. The repeatable seed adds the owner role, four permissions, a standard room type and initial settings. It creates no login credentials or sample tenants. To try the pages, `pnpm db:sample` adds HG Residence with 3 floors, 9 rooms and sample tenants to the database in .env. GitHub sign-in still checks OWNER_GITHUB_ID.

## Upgrade from the original Rental table

Back up the database, stop application writes and test the upgrade on a copy. Only use the following baseline command if the database matches prisma/migrations/20261218000100_baseline/migration.sql and has no Prisma migration history. For a database with custom tables or migrations, reconcile its history first.

```sh
pnpm db:generate
pnpm exec prisma migrate resolve --applied 20261218000100_baseline
pnpm db:migrate
pnpm db:seed
```

The core migration preserves IDs, unit names, positive rents and creation timestamps. It places all rooms on floor 1 of the default property. Each nonempty tenant name becomes a separate tenant and active contract. Verify the inferred start dates, which use the original creation timestamps interpreted as UTC and converted to Phnom Penh dates. Vacant rooms have no active contract.

Use migrations for all installations. The schema push command skips data conversion, check constraints and the partial unique indexes for active contracts and primary tenants.
