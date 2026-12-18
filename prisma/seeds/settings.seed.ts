import type { Prisma } from "@prisma/client";
import { defaultCurrency } from "../../src/shared/constants/currencies.ts";
import { defaultLocale } from "../../src/shared/constants/locales.ts";
import { timeZone } from "../../src/shared/utils/date.ts";

export async function seedSettings(db: Prisma.TransactionClient) {
  for (const [key, value] of Object.entries({
    currency: defaultCurrency,
    locale: defaultLocale,
    timeZone,
  })) {
    await db.setting.upsert({
      where: { key },
      update: {},
      create: { key, value },
    });
  }
}
