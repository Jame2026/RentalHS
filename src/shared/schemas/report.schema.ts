import type { ReportEntry } from "../types/report.types.ts";
import { dateSchema, idSchema } from "../utils/validation.ts";

const month = /^20\d{2}-(0[1-9]|1[0-2])$/;
const isDay = (value: string) => dateSchema.safeParse(value).success;
const isId = (value: string) => idSchema.safeParse(value).success;

export const reportPageSize = 25;

// The month a number of months away from YYYY-MM.
function shiftMonth(value: string, months: number) {
  const [year, number] = value.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + months, 1))
    .toISOString()
    .slice(0, 7);
}

// The report's own filters from a URL, with a month filled in where one is
// needed. Null when a value is wrong, so a typo never shows everything.
export function readReportFilters(
  { filters }: Pick<ReportEntry, "filters">,
  params: Record<string, string | undefined>,
  today: string,
): Record<string, string> | null {
  const result: Record<string, string> = {};
  const take = (
    name: string,
    valid: (value: string) => boolean,
    fallback = "",
  ) => {
    const value = params[name] || fallback;
    if (!value) return true;
    result[name] = value;
    return valid(value);
  };
  const thisMonth = today.slice(0, 7);
  for (const filter of filters) {
    let valid: boolean;
    switch (filter.kind) {
      case "property":
        valid = take("propertyId", isId);
        break;
      case "tenant":
        valid = take("tenantId", isId);
        break;
      case "dates":
        valid =
          take("from", isDay, filter.start && today.slice(0, 4) + "-01-01") &&
          take("to", isDay, filter.start && today);
        if (result.from && result.to && result.from > result.to) valid = false;
        break;
      case "month":
        valid = take("month", (value) => month.test(value), thisMonth);
        break;
      case "months":
        valid =
          take("toMonth", (value) => month.test(value), thisMonth) &&
          take(
            "fromMonth",
            (value) => month.test(value) && value <= result.toMonth,
            shiftMonth(result.toMonth, -11),
          );
        break;
      default: {
        const { choices } = filter;
        valid = take(filter.kind, (value) =>
          choices.some((choice) => choice.value === value),
        );
      }
    }
    if (!valid) return null;
  }
  return result;
}
