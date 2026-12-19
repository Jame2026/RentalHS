// Sets the owner's sign-in email, phone and password, and grants the
// super administrator role. Run in your own terminal:
//   pnpm owner:setup --email you@example.com --phone 012345678
// The password is typed at a hidden prompt and never passed as an argument.
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { createInterface } from "node:readline";
import { PrismaClient } from "@prisma/client";
import { databaseUrl } from "../src/backend/config/database-url.ts";
import { hashPassword } from "../src/backend/auth/password.ts";
import { checkPassword, parseOwnerArgs } from "./owner-input.ts";

const ownerId = "default-owner";

function ask(question: string) {
  return new Promise<string>((resolve) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    process.stdout.write(question);
    // Echo nothing while the password is typed.
    (rl as unknown as { _writeToOutput: () => void })._writeToOutput = () => {};
    rl.question("", (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main() {
  const input = parseOwnerArgs(process.argv.slice(2));
  if ("error" in input) throw new Error(input.error);
  if (!process.stdin.isTTY)
    throw new Error("Run this command in an interactive terminal");

  if (existsSync(".env")) loadEnvFile(".env");
  const url = databaseUrl(process.env);
  if (!url) throw new Error("Set the DB_* fields or DATABASE_URL in .env");

  console.log(
    "Type the password and press Enter. Nothing appears while you type.",
  );
  const password = await ask("Create password: ");
  const confirmation = await ask("Confirm password: ");
  const problem = checkPassword(password, confirmation);
  if (problem) throw new Error(problem);
  const passwordHash = await hashPassword(password);

  const db = new PrismaClient({ datasourceUrl: url });
  try {
    await db.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        { id: string }[]
      >`SELECT id FROM users WHERE id=${ownerId} FOR UPDATE`;
      if (locked.length !== 1)
        throw new Error(
          "Owner not found. Run pnpm db:migrate and pnpm db:seed first",
        );
      const owner = await tx.user.findUniqueOrThrow({
        where: { id: ownerId },
        select: { disabledAt: true, emailVerified: true },
      });
      if (owner.disabledAt) throw new Error("The owner account is disabled");
      const taken = await tx.user.findFirst({
        where: { email: input.data.email, id: { not: ownerId } },
        select: { id: true },
      });
      if (taken) throw new Error("Another account already uses this email");

      await tx.user.update({
        where: { id: ownerId },
        data: {
          email: input.data.email,
          emailVerified: owner.emailVerified ?? new Date(),
          phone: input.data.phone,
          passwordHash,
        },
      });
      const admin = await tx.role.upsert({
        where: { code: "super_admin" },
        update: {},
        create: { code: "super_admin", name: "Administrator" },
      });
      const key = { userId: ownerId, roleId: admin.id };
      await tx.userRole.upsert({
        where: { userId_roleId: key },
        update: {},
        create: key,
      });
      // A new password ends existing sessions and outstanding reset links.
      await tx.session.deleteMany({ where: { userId: ownerId } });
      await tx.verificationToken.deleteMany({
        where: { identifier: "reset:" + ownerId },
      });
      await tx.auditLog.create({
        data: {
          userId: ownerId,
          action: "account.provision",
          entity: "user",
          entityId: ownerId,
        },
      });
    });
  } finally {
    await db.$disconnect();
  }
  console.log(
    "Owner account ready. Sign in with " +
      input.data.email +
      " and your new password.",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Owner setup failed");
  process.exitCode = 1;
});
