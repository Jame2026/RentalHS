"use client";

import { useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Badge, pill, type BadgeTone } from "@/frontend/components/ui/Badge";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { formatMinor } from "@/frontend/features/billing/utils/billing-format";
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from "@/frontend/lib/icons";
import {
  activityKinds,
  type ActivityKind,
  type ActivityPage,
  type ActivityRow,
} from "@/shared/activity-logs";
import {
  formatDateTime,
  formatDayMonthYear,
  timeZone,
} from "@/shared/utils/date";
import styles from "./ActivityLogsPage.module.css";

const pageSize = 25;
const filters = ["q", "user", "action", "section", "from", "to", "important"];
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  timeStyle: "medium",
  hourCycle: "h23",
});

type Text = [en: string, km: string];
type Translate = (...text: Text) => string;
const kinds: Record<ActivityKind, Text> = {
  created: ["Created", "បានបង្កើត"],
  updated: ["Updated", "បានកែប្រែ"],
  voided: ["Voided", "បានចាត់ទុកជាមោឃៈ"],
  archived: ["Archived", "បានទុកក្នុងបណ្ណសារ"],
  restored: ["Restored", "បានស្ដារឡើងវិញ"],
  exported: ["Exported", "បាននាំចេញ"],
  signed_in: ["Signed in", "បានចូលប្រព័ន្ធ"],
  signed_out: ["Signed out", "បានចេញពីប្រព័ន្ធ"],
  sign_in_failed: ["Sign-in failed", "ចូលប្រព័ន្ធមិនបានសម្រេច"],
};
const tones: Partial<Record<ActivityKind, BadgeTone>> = {
  created: "success",
  updated: "occupied",
  voided: "error",
  sign_in_failed: "error",
};
const labels: Record<string, Text> = {
  auth: ["Authentication", "ការផ្ទៀងផ្ទាត់អត្តសញ្ញាណ"],
  account: ["Account", "គណនី"],
  user: ["User", "អ្នកប្រើប្រាស់"],
  organization: ["Organization", "អង្គភាព"],
  property: ["Property", "អចលនទ្រព្យ"],
  room: ["Room", "បន្ទប់"],
  tenant: ["Tenant", "អ្នកជួល"],
  occupant: ["Occupant", "អ្នកស្នាក់នៅ"],
  assignment: ["Room assignment", "ការចាត់បន្ទប់"],
  contract: ["Contract", "កិច្ចសន្យា"],
  payment: ["Payment", "ការទូទាត់"],
  invoice: ["Invoice", "វិក្កយបត្រ"],
  deposit: ["Deposit", "ប្រាក់កក់"],
  receipt: ["Receipt", "បង្កាន់ដៃ"],
  expense: ["Expense", "ចំណាយ"],
  ledger: ["Ledger", "សៀវភៅបញ្ជី"],
  report: ["Report", "របាយការណ៍"],
  billing: ["Billing", "ការចេញវិក្កយបត្រ"],
  exchange_rate: ["Exchange rate", "អត្រាប្តូរប្រាក់"],
  utility_rate: ["Utility rate", "តម្លៃសេវាប្រើប្រាស់"],
  fee: ["Fee", "ថ្លៃសេវា"],
  meter: ["Meter", "កុងទ័រ"],
  maintenance: ["Maintenance", "ការថែទាំ"],
  asset: ["Asset", "ទ្រព្យសកម្ម"],
  inventory: ["Inventory", "សារពើភណ្ឌ"],
  notification: ["Notification", "ការជូនដំណឹង"],
  settings: ["Settings", "ការកំណត់"],
  document_numbers: ["Document numbers", "លេខឯកសារ"],
  activity_log: ["Activity log", "កំណត់ត្រាសកម្មភាព"],
  super_admin: ["Super admin", "អ្នកគ្រប់គ្រងកំពូល"],
  admin: ["Admin", "អ្នកគ្រប់គ្រងប្រព័ន្ធ"],
  owner: ["Owner", "ម្ចាស់"],
  manager: ["Manager", "អ្នកគ្រប់គ្រង"],
  staff: ["Staff", "បុគ្គលិក"],
  correction: ["Correction", "ការកែតម្រូវ"],
  duplicate: ["Duplicate entry", "ទិន្នន័យស្ទួន"],
  redacted: ["Other reason (details redacted)", "មូលហេតុផ្សេង (បានលាក់ព័ត៌មានលម្អិត)"],
  phone: ["Phone", "ទូរសព្ទ"],
  emergencyPhone: ["Emergency phone", "ទូរសព្ទបន្ទាន់"],
  language: ["Language", "ភាសា"],
  gender: ["Gender", "ភេទ"],
  preferredChannel: ["Preferred channel", "មធ្យោបាយទំនាក់ទំនង"],
  name: ["Name", "ឈ្មោះ"],
  email: ["Email", "អ៊ីមែល"],
  role: ["Role", "តួនាទី"],
  active: ["Active", "សកម្ម"],
  status: ["Status", "ស្ថានភាព"],
  type: ["Type", "ប្រភេទ"],
  currency: ["Currency", "រូបិយប័ណ្ណ"],
  amount: ["Amount", "ចំនួនទឹកប្រាក់"],
  amountMinor: ["Amount (minor units)", "ទឹកប្រាក់ (ឯកតាតូច)"],
  totalMinor: ["Total (minor units)", "សរុប (ឯកតាតូច)"],
  method: ["Method", "វិធីសាស្ត្រ"],
  rent: ["Rent", "ថ្លៃជួល"],
  capacity: ["Capacity", "ចំនួនមនុស្សអតិបរមា"],
  defaultDeposit: ["Default deposit", "ប្រាក់កក់លំនាំដើម"],
  depositMonths: ["Deposit months", "ចំនួនខែកក់"],
  dueDay: ["Due day", "ថ្ងៃកំណត់បង់ប្រាក់"],
  graceDays: ["Grace days", "ចំនួនថ្ងៃអនុគ្រោះ"],
  startDate: ["Start date", "ថ្ងៃចាប់ផ្ដើម"],
  endDate: ["End date", "ថ្ងៃបញ្ចប់"],
  dueDate: ["Due date", "កាលបរិច្ឆេទកំណត់បង់ប្រាក់"],
  electricityRate: ["Electricity rate", "តម្លៃអគ្គិសនី"],
  waterRate: ["Water rate", "តម្លៃទឹក"],
  trashFee: ["Trash fee", "ថ្លៃសំរាម"],
  wifiFee: ["Wi-Fi fee", "ថ្លៃ Wi-Fi"],
  commonFee: ["Common fee", "ថ្លៃសេវារួម"],
  rate: ["Rate", "អត្រា"],
  unitPrice: ["Unit price", "តម្លៃឯកតា"],
};

function label(key: string | null, t: Translate) {
  if (!key) return "—";
  const code = key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  for (const candidate of [key, code, code.replace(/s$/, "")]) {
    if (Object.hasOwn(labels, candidate)) return t(...labels[candidate]);
  }
  return code.replace(/[_.]+/g, " ").replace(/^./, (c) => c.toUpperCase());
}

// These events describe more than the broad kind used by the filter and badge.
const messages: Record<string, Text> = {
  "payment.record": ["Recorded payment", "បានកត់ត្រាការទូទាត់"],
  "deposit.record": ["Recorded deposit", "បានកត់ត្រាប្រាក់កក់"],
  "deposit.refunded": ["Refunded deposit", "បានសងប្រាក់កក់វិញ"],
  "deposit.forfeited": ["Forfeited deposit", "បានដកហូតប្រាក់កក់"],
  "user.role.change": ["Changed user role", "បានប្ដូរតួនាទីអ្នកប្រើប្រាស់"],
  "user.activate": ["Activated user account", "បានបើកគណនីអ្នកប្រើប្រាស់"],
  "user.deactivate": ["Deactivated user account", "បានបិទគណនីអ្នកប្រើប្រាស់"],
  "user.invite": ["Invited a user", "បានអញ្ជើញអ្នកប្រើប្រាស់"],
  "user.password.reset": ["Reset user password", "បានកំណត់ពាក្យសម្ងាត់ឡើងវិញ"],
  "assignment.move_in": ["Moved tenant in", "បានបញ្ចូលអ្នកជួលឱ្យចូលស្នាក់នៅ"],
  "assignment.transfer": ["Transferred tenant", "បានផ្ទេរអ្នកជួល"],
  "contract.renew": ["Renewed contract", "បានបន្តកិច្ចសន្យា"],
  "contract.end": ["Ended contract", "បានបញ្ចប់កិច្ចសន្យា"],
  "contract.terms.update": ["Updated contract terms", "បានកែប្រែលក្ខខណ្ឌកិច្ចសន្យា"],
  "meter.reading": ["Recorded meter reading", "បានកត់ត្រាលេខកុងទ័រ"],
  "notification.send_again": ["Resent notification", "បានផ្ញើការជូនដំណឹងម្ដងទៀត"],
};

function sentence(row: ActivityRow, t: Translate) {
  const verb = t(...kinds[row.kind]);
  if (
    row.kind === "signed_in" ||
    row.kind === "signed_out" ||
    row.kind === "sign_in_failed"
  )
    return verb;
  const key = row.messageKey || row.action;
  const subject = label(row.recordType || row.section, t);
  const description = Object.hasOwn(messages, key)
    ? t(...messages[key])
    : t(`${verb} ${subject.toLowerCase()}`, `${verb}${subject}`);
  const values = row.messageValues;
  const refs = [
    "invoiceNumber",
    "paymentNumber",
    "receiptNumber",
    "contractNumber",
    "tenantNumber",
    "roomNumber",
    "propertyCode",
  ].flatMap((field) =>
    typeof values[field] === "string" ? [values[field]] : [],
  );
  const { amountMinor, currency, count } = values;
  if (
    (currency === "USD" || currency === "KHR") &&
    (typeof amountMinor === "string" || typeof amountMinor === "number") &&
    /^-?\d+$/.test(String(amountMinor))
  ) {
    refs.push(formatMinor(String(amountMinor), currency));
  }
  if (typeof count === "number")
    refs.push(
      t(`${count} ${count === 1 ? "record" : "records"}`, `${count} កំណត់ត្រា`),
    );
  return [description, refs.join(" · ")].filter(Boolean).join(" ");
}

function KindBadge({ row, t }: RowProps) {
  if (row.kind === "exported")
    return (
      <span
        className={`${pill} bg-purple-50 text-purple-800 dark:bg-purple-400/15 dark:text-purple-300`}
      >
        {t(...kinds.exported)}
      </span>
    );
  return (
    <Badge tone={tones[row.kind] ?? "neutral"}>{t(...kinds[row.kind])}</Badge>
  );
}

function actor(row: ActivityRow, t: Translate) {
  if (!row.userId && row.userName === "System") return t("System", "ប្រព័ន្ធ");
  return row.userName || t("Unknown user", "មិនស្គាល់អ្នកប្រើប្រាស់");
}

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(
      (word) =>
        graphemes.segment(word)[Symbol.iterator]().next().value?.segment,
    )
    .join("")
    .toUpperCase();
}

type RowProps = { row: ActivityRow; t: Translate };
function changeValue(value: unknown, t: Translate) {
  if (typeof value === "boolean")
    return value ? t("Yes", "បាទ/ចាស") : t("No", "ទេ");
  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T/.test(value) &&
    Number.isFinite(Date.parse(value))
  )
    return formatDayMonthYear(value);
  if (typeof value === "string" && Object.hasOwn(labels, value))
    return label(value, t);
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "—";
}

function Details({ row, t, locale }: RowProps & { locale: string }) {
  const changes = Object.entries(row.changes ?? {});
  const metadata = [
    [
      t("Time", "ពេលវេលា"),
      `${formatDayMonthYear(row.createdAt)} ${clock.format(new Date(row.createdAt))}`,
    ],
    [t("User", "អ្នកប្រើប្រាស់"), actor(row, t)],
    [t("Role", "តួនាទី"), label(row.userRole, t)],
    [t("Section", "ផ្នែក"), label(row.section, t)],
    [t("Device", "ឧបករណ៍"), row.userAgent],
    [t("IP address", "អាសយដ្ឋាន IP"), row.ipAddress],
  ];
  return (
    <div className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <KindBadge row={row} t={t} />
          {row.isImportant && (
            <Badge tone="warning">{t("Important", "សំខាន់")}</Badge>
          )}
        </div>
        <p className="mt-2 text-base font-semibold">{sentence(row, t)}</p>
      </div>
      {changes.length > 0 && (
        <section className="overflow-hidden rounded-lg border border-base-300">
          <h3 className="bg-table-head px-3 py-2">
            {t("Changes", "ការផ្លាស់ប្ដូរ")}
          </h3>
          {changes.map(([field, change]) => (
            <div key={field} className="border-t border-base-300 p-3">
              <p className="mb-1 font-medium">{label(field, t)}</p>
              {change &&
              typeof change === "object" &&
              "before" in change &&
              "after" in change ? (
                <dl className="grid grid-cols-2 gap-3 tabular-nums">
                  <div>
                    <dt className="text-xs text-muted">{t("Before", "មុន")}</dt>
                    <dd>{changeValue(change.before, t)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">{t("After", "ក្រោយ")}</dt>
                    <dd className="font-semibold text-primary-text">
                      {changeValue(change.after, t)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-muted">
                  {t("Changed · values hidden", "បានកែប្រែ · តម្លៃត្រូវបានលាក់")}
                </p>
              )}
            </div>
          ))}
        </section>
      )}
      {row.reason && (
        <div className="rounded-lg bg-tint-warning p-3 text-warning-text">
          <h3>{t("Reason", "មូលហេតុ")}</h3>
          <p>
            {Object.hasOwn(labels, row.reason)
              ? label(row.reason, t)
              : row.reason}
          </p>
        </div>
      )}
      <dl className="grid gap-3 border-t border-base-300 pt-4 text-sm">
        {metadata.map(([title, value]) => (
          <div key={title} className="flex justify-between gap-3">
            <dt className="shrink-0 text-muted">{title}</dt>
            <dd className="text-right font-medium">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {row.href && /^\/(?!\/)/.test(row.href) && !/[\\\s]/.test(row.href) && (
        <a className="btn btn-outline text-primary-text" href={`/${locale}${row.href}`}>
          {t("View record", "មើលកំណត់ត្រា")}
          <ArrowRightIcon className="size-4" />
        </a>
      )}
    </div>
  );
}

function ActivityList({
  data,
  t,
  locale,
}: {
  data: ActivityPage;
  t: Translate;
  locale: string;
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const [sheet, setSheet] = useState(false);
  const selected =
    data.rows.find((row) => row.id === selectedId) ?? data.rows[0];
  const [now] = useState(() => new Date());
  const today = formatDayMonthYear(now);
  const yesterday = formatDayMonthYear(new Date(now.getTime() - 86400000));
  const title = t("Activity details", "ព័ត៌មានលម្អិតអំពីសកម្មភាព");
  const headings = [
    t("Time", "ពេលវេលា"),
    t("User", "អ្នកប្រើប្រាស់"),
    t("Action", "សកម្មភាព"),
    t("What happened", "អ្វីដែលបានកើតឡើង"),
    t("Section", "ផ្នែក"),
  ];
  return (
    <>
      <div className={styles.tableWrap}>
        <table className={`table ${styles.table}`}>
          <thead>
            <tr>
              {headings.map((heading) => (
                <th key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => {
              const [day, time] = formatDateTime(row.createdAt).split(" ");
              const name = actor(row, t);
              const active = row.id === selected.id;
              return (
                <tr key={row.id} data-active={active}>
                  <td>
                    <time dateTime={row.createdAt} className="tabular-nums">
                      <span>
                        {day === today
                          ? t("Today", "ថ្ងៃនេះ")
                          : day === yesterday
                            ? t("Yesterday", "ម្សិលមិញ")
                            : day}
                      </span>
                      <span className="block text-xs text-muted">{time}</span>
                    </time>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="grid size-8 shrink-0 place-items-center rounded-full bg-tint-primary text-xs font-semibold text-primary-text"
                      >
                        {initials(name)}
                      </span>
                      <div>
                        <p className="font-medium">{name}</p>
                        <p className="text-xs text-muted">
                          {label(row.userRole, t)}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <KindBadge row={row} t={t} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.sentence}
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedId(row.id);
                        setSheet(window.matchMedia("(width < 64rem)").matches);
                      }}
                    >
                      {sentence(row, t)}
                    </button>
                  </td>
                  <td>
                    <div className="grid justify-items-start gap-1 text-secondary-text">
                      {label(row.section, t)}
                      {row.isImportant && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning-text">
                          <ExclamationTriangleIcon className="size-4 shrink-0" />
                          {t("Important", "សំខាន់")}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <aside className={`panel ${styles.details}`} aria-live="polite">
        <h2 className="mb-4 border-b border-base-300 pb-3 text-base">
          {title}
        </h2>
        <Details row={selected} t={t} locale={locale} />
      </aside>
      {sheet && (
        <Modal
          title={title}
          onClose={() => setSheet(false)}
          className={styles.sheet}
        >
          <button
            type="button"
            aria-label={t("Close", "បិទ")}
            className="btn btn-circle btn-ghost absolute top-4 right-3"
            onClick={() => setSheet(false)}
          >
            <XMarkIcon className="size-5" />
          </button>
          <Details row={selected} t={t} locale={locale} />
        </Modal>
      )}
    </>
  );
}

export default function ActivityLogsPage({
  data,
  locale,
}: {
  data: ActivityPage;
  locale: string;
}) {
  const t: Translate = (en, km) => (locale === "km" ? km : en);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const scope = new URLSearchParams();
  const property = params.get("propertyId");
  if (property) scope.set("propertyId", property);
  const query = new URLSearchParams(scope);
  for (const key of filters) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  const filtered = query.size > scope.size;
  function navigate(next: URLSearchParams) {
    startTransition(() =>
      router.push(next.size ? `${pathname}?${next}` : pathname, {
        scroll: false,
      }),
    );
  }
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = new URLSearchParams(scope);
    for (const [key, value] of new FormData(event.currentTarget)) {
      if (typeof value === "string" && value.trim())
        next.set(key, value.trim());
    }
    navigate(next);
  }
  function goTo(page: number) {
    const next = new URLSearchParams(query);
    if (page > 1) next.set("page", String(page));
    navigate(next);
  }
  const pages = Math.ceil(data.total / pageSize);
  const start = (data.page - 1) * pageSize;
  const stats = [
    {
      label: t("Today", "ថ្ងៃនេះ"),
      value: data.stats.today,
      icon: ClockIcon,
      tone: "bg-tint-primary text-primary-text",
    },
    {
      label: t("This week", "សប្ដាហ៍នេះ"),
      value: data.stats.week,
      icon: CalendarDaysIcon,
      tone: "bg-tint-info text-info-text",
    },
    {
      label: t("Important this week", "សកម្មភាពសំខាន់សប្ដាហ៍នេះ"),
      value: data.stats.important,
      icon: ExclamationTriangleIcon,
      tone: "bg-tint-warning text-warning-text",
    },
    {
      label: t("Failed sign-ins today", "ការចូលមិនបានសម្រេចថ្ងៃនេះ"),
      value: data.stats.failed,
      icon: LockClosedIcon,
      tone: "bg-tint-error text-error-text",
    },
  ];
  const search = t("Search activity", "ស្វែងរកសកម្មភាព");
  const clear = t("Clear", "សម្អាត");
  const allUsers = t("All users", "អ្នកប្រើប្រាស់ទាំងអស់");
  const allActions = t("All actions", "សកម្មភាពទាំងអស់");
  const allSections = t("All sections", "គ្រប់ផ្នែក");
  return (
    <div className="grid min-w-0 gap-5" lang={locale}>
      <PageHeader
        title={t("Activity Logs", "កំណត់ត្រាសកម្មភាព")}
        subtitle={t("Who did what, and when", "នរណាបានធ្វើអ្វី និងនៅពេលណា")}
        actions={
          data.canExport && (
            <a
              download
              className="btn btn-primary"
              href={`/api/v1/activity-logs/csv${query.size ? `?${query}` : ""}`}
            >
              <ArrowDownTrayIcon className="size-5" />
              {t("Download CSV", "ទាញយក CSV")}
            </a>
          )
        }
      />
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="panel relative p-4 sm:px-5">
            <dt className="text-sm font-medium text-secondary-text">
              {label}
              <span
                className={`absolute right-4 bottom-4 grid size-8 place-items-center rounded-lg ${tone}`}
              >
                <Icon className="size-5" />
              </span>
            </dt>
            <dd className="mt-2 text-2xl font-semibold tabular-nums">
              {value.toLocaleString("en-US")}
            </dd>
          </div>
        ))}
      </dl>
      <div className={styles.layout} aria-busy={pending}>
        <form
          key={`filters:${params.toString()}`}
          role="search"
          className={styles.filters}
          onSubmit={apply}
          onChange={(event) => {
            const input = event.target;
            if (
              input instanceof HTMLSelectElement ||
              (input instanceof HTMLInputElement && input.name !== "q")
            )
              event.currentTarget.requestSubmit();
          }}
        >
          <div className={styles.search}>
            <Input
              type="search"
              name="q"
              defaultValue={query.get("q") ?? ""}
              placeholder={search}
              aria-label={search}
              className="pr-10"
            />
            <button
              className="btn btn-ghost btn-square absolute top-0 right-0 z-1"
              aria-label={search}
              type="submit"
            >
              <MagnifyingGlassIcon className="size-5" />
            </button>
          </div>
          <Select
            name="user"
            aria-label={allUsers}
            defaultValue={query.get("user") ?? ""}
          >
            <option value="">{allUsers}</option>
            {data.users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.name}
              </option>
            ))}
          </Select>
          <Select
            name="action"
            aria-label={allActions}
            defaultValue={query.get("action") ?? ""}
          >
            <option value="">{allActions}</option>
            {activityKinds.map((kind) => (
              <option key={kind} value={kind}>
                {t(...kinds[kind])}
              </option>
            ))}
          </Select>
          <Select
            name="section"
            aria-label={allSections}
            defaultValue={query.get("section") ?? ""}
          >
            <option value="">{allSections}</option>
            {data.sections.map((section) => (
              <option key={section} value={section}>
                {label(section, t)}
              </option>
            ))}
          </Select>
          {(["from", "to"] as const).map((key) => (
            <label key={key} className={styles.date}>
              {key === "from" ? t("From", "ពី") : t("To", "ដល់")}
              <DateSelect
                name={key}
                defaultValue={query.get(key) ?? ""}
                maxYear={new Date().getFullYear()}
              />
            </label>
          ))}
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="important"
              value="true"
              defaultChecked={query.get("important") === "true"}
              className="checkbox checkbox-primary checkbox-sm"
            />
            {t("Important only", "តែសកម្មភាពសំខាន់")}
          </label>
          <button
            type="reset"
            className="btn btn-ghost justify-self-end text-secondary-text"
            onClick={() => navigate(scope)}
          >
            <XMarkIcon className="size-4" />
            {clear}
          </button>
        </form>
        {data.rows.length ? (
          <ActivityList
            key={`list:${params.toString()}`}
            data={data}
            t={t}
            locale={locale}
          />
        ) : (
          <div className={styles.empty}>
            <EmptyState>
              {filtered
                ? t(
                    "No activities match your filters.",
                    "រកមិនឃើញសកម្មភាពតាមតម្រងរបស់អ្នកទេ។",
                  )
                : t(
                    "No activity recorded yet.",
                    "មិនទាន់មានសកម្មភាពត្រូវបានកត់ត្រាទេ។",
                  )}
            </EmptyState>
            {filtered && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => navigate(scope)}
              >
                {t("Clear filters", "សម្អាតតម្រង")}
              </button>
            )}
          </div>
        )}
        {data.total > 0 && (
          <nav
            className={styles.pager}
            aria-label={t("Activity pages", "ទំព័រសកម្មភាព")}
          >
            <span>
              {data.rows.length
                ? `${start + 1}–${start + data.rows.length} ${t("of", "នៃ")} `
                : ""}
              {data.total}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="btn btn-sm btn-square"
                aria-label={t("Previous page", "ទំព័រមុន")}
                disabled={pending || data.page <= 1}
                onClick={() => goTo(data.page - 1)}
              >
                <ChevronLeftIcon className="size-4" />
              </button>
              {data.page} / {pages}
              <button
                type="button"
                className="btn btn-sm btn-square"
                aria-label={t("Next page", "ទំព័របន្ទាប់")}
                disabled={pending || data.page >= pages}
                onClick={() => goTo(data.page + 1)}
              >
                <ChevronRightIcon className="size-4" />
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
