import { readApi, ApiReadError } from "@/frontend/lib/server-api";
import type { ContractList } from "@/shared/types/contract.types";
import { termsFields } from "@/shared/constants/terms";
import { getTranslations } from "next-intl/server";
import {
  contractQuerySchema,
  type ContractQuery,
} from "@/shared/schemas/contract.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { ContractsPage } from "@/frontend/features/contracts/ContractsPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const pick = (key: string) =>
    typeof raw[key] === "string" && raw[key] ? raw[key] : undefined;
  const parsed = contractQuerySchema.safeParse({
    q: pick("q")?.slice(0, 80),
    state: pick("state"),
    agreement: pick("agreement"),
    page: pick("page"),
    limit: pick("limit"),
  });
  // An invalid link falls back to the full list.
  const query = parsed.success ? parsed.data : contractQuerySchema.parse({});
  const list = await load(query);
  if (!list) {
    const t = await getTranslations();
    return <Alert>{t("conDenied")}</Alert>;
  }
  return (
    <ContractsPage
      list={list}
      q={query.q ?? ""}
      state={query.state ?? ""}
      agreement={query.agreement ?? ""}
      termFields={termsFields.map((name) => `{${name}}`).join(" ")}
    />
  );
}

async function load(query: ContractQuery) {
  try {
    return await readApi<ContractList>("contracts", query);
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "FORBIDDEN")
      return null;
    throw error;
  }
}
