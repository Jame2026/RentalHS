import { getTranslations } from "next-intl/server";
import {
  userListQuerySchema,
  type UserList,
} from "@/shared/schemas/user-admin.schema";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { UsersPage } from "@/frontend/features/users/UsersPage";

// Administration > Users. Every value comes from the API; the URL holds the
// search, filters, sort and page.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = userListQuerySchema.parse(
    Object.fromEntries(
      Object.entries(params).map(([key, value]) => [
        key,
        Array.isArray(value) ? value[0] : value,
      ]),
    ),
  );
  // Only API refusals render here; the sign-in redirect must pass through.
  const list = await readApi<UserList>("users", query).catch(
    (error: unknown) => {
      if (error instanceof ApiReadError) return error;
      throw error;
    },
  );
  if (list instanceof ApiReadError) {
    const t = await getTranslations();
    return (
      <div className="grid gap-5">
        <h1 className="text-2xl font-semibold khmer-safe">{t("usrTitle")}</h1>
        <Alert>
          {t(list.code === "FORBIDDEN" ? "usrForbidden" : "usrLoadError")}
        </Alert>
      </div>
    );
  }
  return <UsersPage list={list} query={{ ...query, page: list.page }} />;
}
