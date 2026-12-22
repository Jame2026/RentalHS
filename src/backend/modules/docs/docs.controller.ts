import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { openApiDocument } from "./openapi";

// Interactive docs are for local testing. Production serves them only when
// API_DOCS=true is set explicitly.
export function docsEnabled(environment: NodeJS.ProcessEnv = process.env) {
  if (environment.API_DOCS === "false") return false;
  return (
    environment.API_DOCS === "true" || environment.NODE_ENV !== "production"
  );
}

const notFound = () => new Response(null, { status: 404 });
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export function getOpenApi() {
  if (!docsEnabled()) return notFound();
  return Response.json(openApiDocument, { headers });
}

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Summit Rentals API docs</title>
<link rel="stylesheet" href="/api/v1/docs/assets/swagger-ui.css">
</head>
<body>
<div id="swagger-ui"></div>
<script src="/api/v1/docs/assets/swagger-ui-bundle.js"></script>
<script src="/api/v1/docs/assets/init.js"></script>
</body>
</html>`;

const init = `window.ui = SwaggerUIBundle({
  url: "/api/v1/docs/openapi.json",
  dom_id: "#swagger-ui",
  deepLinking: true,
  tryItOutEnabled: true,
  persistAuthorization: false,
});`;

export function getDocsPage() {
  if (!docsEnabled()) return notFound();
  return new Response(page, {
    headers: {
      ...headers,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy":
        "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    },
  });
}

const assets = {
  "swagger-ui.css": "text/css; charset=utf-8",
  "swagger-ui-bundle.js": "text/javascript; charset=utf-8",
  "init.js": "text/javascript; charset=utf-8",
} as const;

export async function getDocsAsset(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  if (!docsEnabled()) return notFound();
  const { file } = await params;
  if (!Object.hasOwn(assets, file)) return notFound();
  const name = file as keyof typeof assets;
  const type = { ...headers, "Content-Type": assets[name] };
  if (name === "init.js") return new Response(init, { headers: type });
  try {
    const body = await readFile(
      join(process.cwd(), "node_modules", "swagger-ui-dist", name),
    );
    return new Response(body, { headers: type });
  } catch {
    return notFound();
  }
}
