import express from "express";
import { printAgreement } from "../modules/contracts";
import { printTenantLedger } from "../modules/tenant-ledger";
import { createApiRouter } from "./routes";
import { adapt } from "./web-adapter";
import { trustProxySetting } from "../lib/client-ip";

export const app = express();
app.disable("x-powered-by");
// Only a trusted proxy may report the client address; see TRUST_PROXY.
app.set("trust proxy", trustProxySetting());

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
