import type { Prisma, PrismaClient } from "@prisma/client";

type Method = (...args: unknown[]) => Prisma.PrismaPromise<unknown>;
type Work = (tx: Prisma.TransactionClient) => Promise<unknown>;
type Options = { isolationLevel?: Prisma.TransactionIsolationLevel };

type Deferred = PromiseLike<unknown> & {
  build: () => Prisma.PrismaPromise<unknown>;
};

const identify = (db: Prisma.TransactionClient, userId: string) =>
  db.$executeRaw`SELECT set_config('rhms.user_id', ${userId}, true)`;

export function restrictedClient(
  client: PrismaClient,
  currentUserId: () => string | null,
): PrismaClient {
  function defer(build: Deferred["build"]) {
    const userId = currentUserId();
    let started: Promise<unknown> | undefined;
    const start = () =>
      (started ??= (async () => {
        if (!userId) return build();
        const [, result] = await client.$transaction([
          identify(client, userId),
          build(),
        ]);
        return result;
      })());
    return {
      [Symbol.toStringTag]: "PrismaPromise",
      build,
      then: (done?: (v: unknown) => unknown, fail?: (e: unknown) => unknown) =>
        start().then(done, fail),
      catch: (fail?: (e: unknown) => unknown) => start().catch(fail),
      finally: (done?: () => void) => start().finally(done),
    };
  }

  async function transaction(work: Work | Deferred[], options?: Options) {
    const userId = currentUserId();
    if (typeof work === "function")
      return client.$transaction(async (tx) => {
        if (userId) await identify(tx, userId);
        return work(tx);
      }, options);
    const queries = work.map((query) => query.build());
    if (!userId) return client.$transaction(queries, options);
    const [, ...results] = await client.$transaction(
      [identify(client, userId), ...queries],
      options,
    );
    return results;
  }

  const bound = (target: object, name: string | symbol) => {
    const method = Reflect.get(target, name) as Method;
    return (...args: unknown[]) => defer(() => method.apply(target, args));
  };

  const delegate = (model: object) =>
    new Proxy(model, {
      get: (target, name) =>
        typeof Reflect.get(target, name) === "function"
          ? bound(target, name)
          : Reflect.get(target, name),
    });

  return new Proxy(client, {
    get(target, name) {
      if (name === "$transaction") return transaction;
      if (typeof name === "string" && /^\$(query|execute)Raw/.test(name))
        return bound(target, name);
      const value = Reflect.get(target, name);
      if (typeof name === "string" && !/^[$_]/.test(name))
        return value && typeof value === "object" ? delegate(value) : value;
      // Anything else that could reach the database is refused.
      if (name === "$connect" || name === "$disconnect")
        return (value as () => unknown).bind(target);
      return undefined;
    },
  });
}
