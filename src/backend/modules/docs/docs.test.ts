import { afterEach, describe, expect, it, vi } from "vitest";
import { errorStatus } from "../../errors/error-codes";
import {
  docsEnabled,
  getDocsAsset,
  getDocsPage,
  getOpenApi,
} from "./docs.controller";
import { openApiDocument } from "./openapi";

const asset = (file: string) =>
  getDocsAsset(new Request("http://localhost/"), {
    params: Promise.resolve({ file }),
  });

afterEach(() => vi.unstubAllEnvs());

describe("API docs gate", () => {
  it("is on outside production and off in production unless requested", () => {
    expect(docsEnabled({ NODE_ENV: "development" } as NodeJS.ProcessEnv)).toBe(
      true,
    );
    expect(docsEnabled({ NODE_ENV: "production" } as NodeJS.ProcessEnv)).toBe(
      false,
    );
    expect(
      docsEnabled({
        NODE_ENV: "production",
        API_DOCS: "true",
      } as NodeJS.ProcessEnv),
    ).toBe(true);
    expect(
      docsEnabled({
        NODE_ENV: "development",
        API_DOCS: "false",
      } as NodeJS.ProcessEnv),
    ).toBe(false);
  });

  it("returns 404 for every docs route in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("API_DOCS", "");
    expect(getOpenApi().status).toBe(404);
    expect(getDocsPage().status).toBe(404);
    expect((await asset("swagger-ui.css")).status).toBe(404);
  });
});

describe("API docs routes", () => {
  it("serves the spec, page and only listed assets", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("API_DOCS", "");
    const spec = await getOpenApi().json();
    expect(spec.openapi).toBe("3.1.0");
    expect(getDocsPage().headers.get("content-type")).toContain("text/html");
    expect((await asset("init.js")).status).toBe(200);
    expect((await asset("swagger-ui-bundle.js")).status).toBe(200);
    expect((await asset("../package.json")).status).toBe(404);
    expect((await asset("index.html")).status).toBe(404);
  });
});

describe("G02 OpenAPI document", () => {
  it("documents each G02 endpoint with its success status", () => {
    const paths = openApiDocument.paths;
    expect(
      Object.keys(paths["/api/v1/auth/forgot-password"].post.responses),
    ).toContain("202");
    expect(
      Object.keys(paths["/api/v1/auth/reset-password"].post.responses),
    ).toContain("204");
    expect(
      Object.keys(paths["/api/v1/users/{id}/disable"].post.responses),
    ).toContain("204");
  });

  it("uses each error code with the status the handler returns", () => {
    type Response = {
      content?: { "application/json"?: { examples?: object } };
    };
    for (const path of Object.values(openApiDocument.paths))
      for (const operation of Object.values(path))
        for (const [status, response] of Object.entries(
          operation.responses as Record<string, Response>,
        ))
          for (const code of Object.keys(
            response.content?.["application/json"]?.examples ?? {},
          ))
            expect(String(errorStatus[code as keyof typeof errorStatus])).toBe(
              status,
            );
  });
});
