# Owner setup

1. Copy .env.example to .env and set DEMO_MODE=false.
2. Set DATABASE_URL to a dedicated empty PostgreSQL database. Run pnpm db:push for local development. Use reviewed Prisma migrations for deployments.
3. Set AUTH_SECRET to a random secret generated with pnpm exec node -p "require('crypto').randomBytes(32).toString('hex')".
4. Register a GitHub OAuth app with callback http://localhost:3000/api/auth/callback/github and set AUTH_GITHUB_ID and AUTH_GITHUB_SECRET. Set OWNER_GITHUB_ID to the numeric GitHub user ID of the permitted owner. Rotate AUTH_SECRET when changing owners to invalidate prior sessions.
5. Run pnpm dev and sign in. Use the actual HTTPS origin for deployed callbacks. Keep demo mode private since it allows anonymous PDF generation.

PDF generation requires a Node.js host with Playwright Chromium and the bundled Khmer font package available at runtime. Run pnpm pdf:install on the host. For Linux containers install Chromium system dependencies as well.