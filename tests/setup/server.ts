import { createServer } from "node:http";
import next from "next";

// The production build has a fixed API rewrite destination. Route requests
// locally so each test origin owns its demo mode, session secret and database.
const hostname = "127.0.0.1";
const port = Number(process.argv[2]);
process.env.API_URL = `http://${hostname}:${port}`;
const frontend = next({ dev: false, hostname, port });
const handle = frontend.getRequestHandler();
const printPage =
  /^\/(en|km)\/(contracts\/[^/]+\/agreement|tenants\/[^/]+\/ledger|reports\/[^/]+)\/print\/?$/;

async function start() {
  await frontend.prepare();
  // Initialize Next's request storage before importing Auth.js via Express.
  const { app } = await import("../../src/backend/server/app.ts");
  createServer((req, res) => {
    const path = req.url?.split("?", 1)[0] ?? "/";
    if (path === "/api" || path.startsWith("/api/") || printPage.test(path)) {
      app(req, res);
    } else {
      void handle(req, res);
    }
  }).listen(port, hostname);
}

void start();
