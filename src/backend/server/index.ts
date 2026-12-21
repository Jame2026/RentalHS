import express from "express";
import { printAgreement } from "../modules/contracts";
import { printTenantLedger } from "../modules/tenant-ledger";
import { createApiRouter } from "./routes";
import { adapt } from "./web-adapter";

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);

app.use("/api", createApiRouter());

// Localized print routes served by Express
app.get("/:locale/contracts/:id/agreement/print", adapt(printAgreement));
app.get("/:locale/tenants/:id/ledger/print", adapt(printTenantLedger));

app.use((_req, res) => {
  res.status(404).json({ error: "NOT_FOUND" });
});

app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    void _next;
    console.error("[api] unhandled error", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "INTERNAL_ERROR" });
    }
  },
);

const host = process.env.API_HOST ?? "127.0.0.1";
const port = Number(process.env.API_PORT ?? 4000);

const server = app.listen(port, host, () => {
  console.log(`[api] Express server listening on http://${host}:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
