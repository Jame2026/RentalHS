import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { restrictedClient } from "@/backend/database/restricted";

function fake() {
  const log: string[] = [];
  // Like Prisma: nothing runs until the query is awaited or batched.
  const query = (name: string) => ({
    name,
    then(done: (value: string) => unknown) {
      log.push(name);
      return Promise.resolve(name).then(done);
    },
  });
  const identity = (_: TemplateStringsArray, id: string) => query("set:" + id);
  const tx = { $executeRaw: identity, room: { findMany: () => query("tx") } };
  const client = {
    $executeRaw: identity,
    $queryRaw: () => query("raw"),
    room: { findMany: () => query("rooms"), fields: { rent: "field" } },
    async $transaction(work: unknown, options?: unknown) {
      log.push("begin" + (options ? JSON.stringify(options) : ""));
      const result =
        typeof work === "function"
          ? await work(tx)
          : await Promise.all(work as PromiseLike<string>[]);
      log.push("commit");
      return result;
    },
  };
  return { log, client: client as unknown as PrismaClient };
}

const as = (userId: string | null) => {
  const { log, client } = fake();
  return { log, db: restrictedClient(client, () => userId) };
};

describe("restricted database client", () => {
  it("sets the identity first, in the query's own transaction", async () => {
    const { log, db } = as("u1");
    await expect(db.room.findMany()).resolves.toBe("rooms");
    await expect(db.$queryRaw`SELECT 1`).resolves.toBe("raw");
    expect(log).toEqual([
      ...["begin", "set:u1", "rooms", "commit"],
      ...["begin", "set:u1", "raw", "commit"],
    ]);
  });

  it("sets nothing without an identified user", async () => {
    const { log, db } = as(null);
    await db.room.findMany();
    await db.$transaction([db.room.findMany()]);
    await db.$transaction(async (tx) => tx.room.findMany());
    expect(log.some((entry) => entry.startsWith("set:"))).toBe(false);
  });

  it("keeps the identity of the caller that built the query", async () => {
    const { log, client } = fake();
    let user = "u1";
    const query = restrictedClient(client, () => user).room.findMany();
    user = "u2";
    await query;
    await query;
    expect(log).toEqual(["begin", "set:u1", "rooms", "commit"]);
  });

  it("identifies interactive transactions and keeps their options", async () => {
    const { log, db } = as("u1");
    await db.$transaction((tx) => tx.room.findMany(), {
      isolationLevel: "Serializable",
    });
    expect(log).toEqual([
      'begin{"isolationLevel":"Serializable"}',
      "set:u1",
      "tx",
      "commit",
    ]);
  });

  it("runs an array transaction once, identity first", async () => {
    const { log, db } = as("u1");
    await expect(
      db.$transaction([db.room.findMany(), db.$queryRaw`SELECT 1`], {
        isolationLevel: "RepeatableRead",
      }),
    ).resolves.toEqual(["rooms", "raw"]);
    expect(log).toEqual([
      'begin{"isolationLevel":"RepeatableRead"}',
      "set:u1",
      "rooms",
      "raw",
      "commit",
    ]);
  });

  it("passes field references through and offers no unscoped escape", () => {
    const { db } = as("u1");
    expect(db.room.fields).toEqual({ rent: "field" });
    expect(db.$extends).toBeUndefined();
  });
});
