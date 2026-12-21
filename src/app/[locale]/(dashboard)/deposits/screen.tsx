import { readApi, ApiReadError } from "@/frontend/lib/server-api";
import type { DepositList } from "@/shared/types/deposit.types";
import { getTranslations } from "next-intl/server";
import {
  depositQuerySchema,
  type DepositQuery,
} from "@/shared/schemas/deposit.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { DepositsPage } from "@/frontend/features/deposits/DepositsPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const pick = (key: string) =>
    typeof raw[key] === "string" && raw[key] ? raw[key] : undefined;
  const parsed = depositQuerySchema.safeParse({
    q: pick("q")?.slice(0, 80),
    status: pick("status"),
    page: pick("page"),
    limit: pick("limit"),
  });
  // An invalid link falls back to the full list.
  const query = parsed.success ? parsed.data : depositQuerySchema.parse({});
  const list = await load(query);
  if (!list) {
    const t = await getTranslations();
    return <Alert>{t("depDenied")}</Alert>;
  }
  return (
    <DepositsPage list={list} q={query.q ?? ""} status={query.status ?? ""} />
  );
}

async function load(query: DepositQuery) {
  try {
    return await readApi<DepositList>("deposits", query);
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "FORBIDDEN")
      return null;
    throw error;
  }
}
