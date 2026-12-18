import { expect, test } from "vitest";
import { databaseUrl } from "../../../src/backend/config/database-url.ts";

test("RentalHS requires complete local credentials and respects the test database override", () => {
  const config = {
    DB_HOST: "localhost",
    DB_PORT: "5432",
    DB_NAME: "RentalHS",
    DB_USER: "",
    DB_PASSWORD: "",
    NODE_ENV: "test",
  } as const;
  expect(databaseUrl(config)).toBeUndefined();
  const local = { ...config, DB_USER: "rental@app", DB_PASSWORD: "a/b%#?" };
  expect(databaseUrl(local)).toBe(
    "postgresql://rental%40app:a%2Fb%25%23%3F@localhost:5432/RentalHS",
  );
  expect(
    databaseUrl({ ...local, DATABASE_URL: "postgresql://localhost/fresh" }),
  ).toBe("postgresql://localhost/fresh");
});
