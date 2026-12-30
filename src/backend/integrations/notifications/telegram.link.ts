import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

export function hashTelegramToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Generates a one-time expiring link token for a tenant to connect their
 * Telegram chat_id by opening the bot first. Only the SHA-256 hash is stored.
 */
export async function createTelegramLinkToken(
  db: PrismaClient,
  tenantId: string,
  createdById: string | null,
  options: { ttlMs?: number; now?: Date } = {},
): Promise<{ token: string; expiresAt: Date; botStartUrl: string | null }> {
  const now = options.now ?? new Date();
  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(now.getTime() + (options.ttlMs ?? DEFAULT_TTL_MS));

  await db.telegramLinkToken.create({
    data: {
      tenantId,
      tokenHash: hashTelegramToken(token),
      expiresAt,
      createdById,
    },
  });

  const username = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  return {
    token,
    expiresAt,
    botStartUrl: username ? `https://t.me/${username}?start=${token}` : null,
  };
}

/**
 * Atomically consumes a valid, unused, unexpired token and saves the verified
 * Telegram chat_id on the tenant. Never matches tenants by Telegram username.
 */
export async function consumeTelegramLinkToken(
  db: PrismaClient,
  rawToken: string,
  chatId: string,
  now: Date = new Date(),
): Promise<{ ok: true; tenantId: string } | { ok: false; reason: string }> {
  const trimmedChatId = chatId.trim();
  if (!/^-?\d{4,20}$/.test(trimmedChatId)) {
    return { ok: false, reason: "invalid_chat_id" };
  }
  const tokenHash = hashTelegramToken(rawToken.trim());

  return db.$transaction(async (tx) => {
    const record = await tx.telegramLinkToken.findUnique({
      where: { tokenHash },
      select: { id: true, tenantId: true, expiresAt: true, usedAt: true },
    });
    if (!record) return { ok: false as const, reason: "not_found" };
    if (record.usedAt) return { ok: false as const, reason: "already_used" };
    if (record.expiresAt <= now) return { ok: false as const, reason: "expired" };

    const claimed = await tx.telegramLinkToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) {
      return { ok: false as const, reason: "already_used" };
    }

    await tx.tenant.update({
      where: { id: record.tenantId },
      data: {
        telegramChatId: trimmedChatId,
        telegramLinkedAt: now,
      },
    });
    return { ok: true as const, tenantId: record.tenantId };
  });
}
