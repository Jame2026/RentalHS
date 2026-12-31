import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { MarkContactedButton } from "@/frontend/features/listings/MarkContactedButton";
import { formatDayMonthYear } from "@/shared/utils/date";
import { localName } from "@/shared/utils/localized";
import { telegramLink } from "@/shared/utils/telegram";
import type { ListingInquiryRow } from "@/shared/schemas/listing.schema";

// The API returns only inquiries for properties this user belongs to.
export default async function Page() {
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const data = await readApi<{ inquiries: ListingInquiryRow[] }>(
    "listings/inquiries",
  ).catch((error: unknown) => {
    if (error instanceof ApiReadError) return error;
    throw error;
  });
  if (data instanceof ApiReadError) return <Alert>{t("inqError")}</Alert>;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="khmer-safe text-2xl font-semibold">{t("inquiries")}</h1>
        <p className="khmer-safe text-sm text-secondary-text">
          {t("inqIntro")}
        </p>
      </div>
      {data.inquiries.length === 0 ? (
        <p className="panel khmer-safe p-6 text-center">{t("inqEmpty")}</p>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>{t("inqRoom")}</th>
                <th>{t("inqVisitor")}</th>
                <th>{t("inqMessage")}</th>
                <th>{t("inqMoveIn")}</th>
                <th>{t("inqSent")}</th>
                <th>{t("inqFollowUp")}</th>
              </tr>
            </thead>
            <tbody>
              {data.inquiries.map((row) => {
                const telegram = telegramLink(row.telegram ?? "");
                return (
                  <tr key={row.id} className="align-top">
                    <td className="khmer-safe">
                      <Link
                        href={`/${locale}/properties/${row.property.id}`}
                        className="link font-medium"
                      >
                        {localName(
                          row.property.name,
                          row.property.nameKm,
                          locale,
                        )}
                      </Link>
                      <div className="text-sm text-secondary-text">
                        {t("inqUnit", { unit: row.room.unit })}
                      </div>
                    </td>
                    <td className="khmer-safe">
                      <div className="font-medium">{row.name}</div>
                      <a href={`tel:${row.phone}`} className="link block">
                        {row.phone}
                      </a>
                      {telegram && (
                        <a
                          href={telegram}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="link block"
                        >
                          Telegram: {row.telegram}
                        </a>
                      )}
                    </td>
                    <td className="khmer-safe max-w-xs break-words whitespace-pre-line">
                      {row.message || "—"}
                    </td>
                    <td className="whitespace-nowrap">
                      {row.preferredMoveIn
                        ? formatDayMonthYear(row.preferredMoveIn)
                        : "—"}
                    </td>
                    <td className="whitespace-nowrap">
                      {formatDayMonthYear(row.createdAt)}
                    </td>
                    <td>
                      {row.status === "new" ? (
                        <MarkContactedButton id={row.id} />
                      ) : (
                        <span className="badge badge-outline">
                          {t(
                            row.status === "closed"
                              ? "inqClosed"
                              : "inqContacted",
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
