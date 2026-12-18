import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";

export async function withTestDatabase(verifyFresh, run) {
  const password = randomBytes(24).toString("hex");
  function docker(args, options = {}) {
    return execFileSync("docker", args, {
      encoding: "utf8",
      windowsHide: true,
      ...options,
    }).trim();
  }
  const container = docker(
    [
      "run",
      "--rm",
      "-d",
      "--tmpfs",
      "/var/lib/postgresql/data",
      "-p",
      "127.0.0.1::5432",
      "-e",
      "POSTGRES_PASSWORD",
      "postgres:16-alpine",
    ],
    { env: { ...process.env, POSTGRES_PASSWORD: password } },
  );
  try {
    const port = docker(["port", container, "5432/tcp"]).split(":").at(-1);
    const url =
      "postgresql://postgres:" + password + "@127.0.0.1:" + port + "/";
    const sql = (input) =>
      docker(
        [
          "exec",
          "-i",
          container,
          "psql",
          "-X",
          "-v",
          "ON_ERROR_STOP=1",
          "-U",
          "postgres",
        ],
        { input },
      );
    for (let i = 0; i < 60; i++) {
      try {
        docker([
          "exec",
          container,
          "pg_isready",
          "-U",
          "postgres",
          "-h",
          "127.0.0.1",
        ]);
        break;
      } catch (error) {
        if (i === 59) throw error;
        await delay(500);
      }
    }
    function cli(database, ...args) {
      execFileSync(
        process.execPath,
        ["node_modules/prisma/build/index.js", ...args],
        {
          stdio: "inherit",
          windowsHide: true,
          env: { ...process.env, DATABASE_URL: url + database },
        },
      );
    }
    sql("CREATE DATABASE fresh;");
    cli("fresh", "migrate", "deploy");
    cli("fresh", "migrate", "status");
    cli("fresh", "db", "seed");
    const fresh = new PrismaClient({ datasourceUrl: url + "fresh" });
    try {
      await verifyFresh(fresh, url + "fresh");
    } finally {
      await fresh.$disconnect();
    }
    const baseline = "20261218000100_baseline";
    sql(
      readFileSync("prisma/migrations/" + baseline + "/migration.sql", "utf8"),
    );
    sql(`INSERT INTO "Rental" (id,unit,tenant,rent,"createdAt") VALUES
 ('old1','A','Dara',250,'2026-01-31 18:00:00'),
 ('old2','B','',180,'2026-01-01'),
 ('old3','C','Dara',280,'2026-01-10');`);
    cli("postgres", "migrate", "resolve", "--applied", baseline);
    cli("postgres", "migrate", "deploy");
    cli(
      "postgres",
      "migrate",
      "diff",
      "--from-schema-datasource",
      "prisma/schema.prisma",
      "--to-schema-datamodel",
      "prisma/schema.prisma",
      "--exit-code",
    );
    cli("postgres", "db", "seed");
    cli("postgres", "db", "seed");
    const db = new PrismaClient({ datasourceUrl: url + "postgres" });
    try {
      await run(db);
    } finally {
      await db.$disconnect();
    }
  } finally {
    docker(["stop", "-t", "2", container]);
  }
}
