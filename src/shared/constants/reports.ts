import type {
  ReportChoice,
  ReportEntry,
  ReportFilter,
  ReportGroup,
  ReportTone,
  Text,
} from "../types/report.types.ts";
import type { PropertyRole } from "./permissions.ts";

// Every report of the Reports page. To add one: add it here, add its query in
// src/backend/modules/reports/report.sources.ts, then set ready to true.

export const reportGroups: { key: ReportGroup; title: Text }[] = [
  { key: "tenants", title: { en: "Tenants", km: "អ្នកជួល" } },
  { key: "rooms", title: { en: "Rooms", km: "បន្ទប់" } },
  { key: "billing", title: { en: "Billing", km: "ការចេញវិក្កយបត្រ" } },
  { key: "collections", title: { en: "Collections", km: "ការប្រមូលប្រាក់" } },
];

const managers: readonly PropertyRole[] = ["owner", "manager"];
const everyone: readonly PropertyRole[] = ["owner", "manager", "staff"];

const choice = (
  value: string,
  en: string,
  km: string,
  tone?: ReportTone,
): ReportChoice => ({ value, label: { en, km }, ...(tone ? { tone } : {}) });
const property: ReportFilter = { kind: "property" };
const tenant: ReportFilter = { kind: "tenant" };
const dates: ReportFilter = { kind: "dates" };

const paymentChoices = [
  choice("unpaid", "Unpaid", "មិនទាន់បង់"),
  choice("partial", "Partly paid", "បង់មួយផ្នែក"),
  choice("paid", "Paid", "បានបង់"),
  choice("overdue", "Overdue", "ហួសកំណត់"),
];

export const actionChoices = [
  choice("move_in", "Move in", "ចូលនៅ", "success"),
  choice("move_out", "Move out", "ចាកចេញ", "warning"),
  choice("transfer", "Transfer", "ប្តូរបន្ទប់", "info"),
];

export const reports: ReportEntry[] = [
  {
    key: "tenant-masterlist",
    group: "tenants",
    title: { en: "Tenant Masterlist", km: "បញ្ជីអ្នកជួលទាំងអស់" },
    description: {
      en: "All tenant records with contact details and status.",
      km: "កំណត់ត្រាអ្នកជួលទាំងអស់ រួមមានព័ត៌មានទំនាក់ទំនង និងស្ថានភាព។",
    },
    route: "/reports/tenant-masterlist",
    filters: [
      property,
      {
        kind: "status",
        choices: [
          choice("current", "Current", "កំពុងជួល", "success"),
          choice("waiting", "Without a room", "មិនទាន់មានបន្ទប់", "info"),
          choice("former", "Moved out", "បានចាកចេញ", "neutral"),
        ],
      },
    ],
    empty: {
      en: "No tenants match these filters.",
      km: "មិនមានអ្នកជួលត្រូវនឹងលក្ខខណ្ឌនេះទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "current-tenants",
    group: "tenants",
    title: { en: "Current Tenant List", km: "បញ្ជីអ្នកជួលបច្ចុប្បន្ន" },
    description: {
      en: "Tenants currently occupying a room.",
      km: "អ្នកជួលដែលកំពុងស្នាក់នៅក្នុងបន្ទប់។",
    },
    route: "/reports/current-tenants",
    filters: [property],
    empty: {
      en: "No current tenants yet.",
      km: "មិនទាន់មានអ្នកជួលបច្ចុប្បន្នទេ។",
    },
    roles: everyone,
    ready: true,
  },
  {
    key: "tenant-ledger",
    group: "tenants",
    title: { en: "Tenant Account Ledger", km: "បញ្ជីគណនីអ្នកជួល" },
    description: {
      en: "Debits, credits and running balance of a tenant account.",
      km: "ឥណពន្ធ ឥណទាន និងសមតុល្យបន្តបន្ទាប់នៃគណនីអ្នកជួល។",
    },
    route: "/reports/tenant-ledger",
    filters: [tenant, dates],
    empty: {
      en: "No ledger entries for these filters.",
      km: "មិនមានកំណត់ត្រាគណនីសម្រាប់លក្ខខណ្ឌនេះទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "contract-expiration",
    group: "tenants",
    title: {
      en: "Contract Expiration Report",
      km: "របាយការណ៍កិច្ចសន្យាជិតផុតកំណត់",
    },
    description: {
      en: "Active contracts ending within a date range.",
      km: "កិច្ចសន្យាកំពុងមានសុពលភាព ដែលផុតកំណត់ក្នុងចន្លោះកាលបរិច្ឆេទ។",
    },
    route: "/reports/contract-expiration",
    filters: [property, dates],
    empty: {
      en: "No contracts end within this date range.",
      km: "មិនមានកិច្ចសន្យាផុតកំណត់ក្នុងចន្លោះកាលបរិច្ឆេទនេះទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "vacant-rooms",
    group: "rooms",
    title: { en: "Vacant Room List", km: "បញ្ជីបន្ទប់ទំនេរ" },
    description: {
      en: "Rooms available for assignment.",
      km: "បន្ទប់ទំនេរដែលអាចចាត់ឱ្យអ្នកជួលបាន។",
    },
    route: "/reports/vacant-rooms",
    filters: [property],
    subtitle: {
      en: "Rooms ready to rent on {date}",
      km: "បន្ទប់ដែលអាចជួលបាន នៅថ្ងៃ {date}",
    },
    note: {
      en: "Rent lost = monthly rent ÷ 30 × days empty. Rooms in maintenance are not included.",
      km: "បាត់បង់ = ថ្លៃជួលប្រចាំខែ ÷ 30 × ចំនួនថ្ងៃទំនេរ។ មិនរាប់បញ្ចូលបន្ទប់កំពុងជួសជុលទេ។",
    },
    empty: {
      en: "No vacant rooms. Every room is occupied or in maintenance.",
      km: "គ្មានបន្ទប់ទំនេរទេ។ បន្ទប់ទាំងអស់មានអ្នកជួល ឬកំពុងជួសជុល។",
    },
    roles: everyone,
    ready: true,
  },
  {
    key: "room-occupancy",
    group: "rooms",
    title: { en: "Room Occupancy Report", km: "របាយការណ៍អត្រាជួលបន្ទប់" },
    description: {
      en: "Occupancy rate per property.",
      km: "អត្រាបន្ទប់មានអ្នកជួល តាមអគារនីមួយៗ។",
    },
    route: "/reports/room-occupancy",
    filters: [property],
    subtitle: {
      en: "Occupancy per property on {date}",
      km: "អត្រាជួលតាមអគារ នៅថ្ងៃ {date}",
    },
    note: {
      en: "Occupancy = occupied rooms ÷ all rooms, including rooms in maintenance.",
      km: "អត្រាជួល = បន្ទប់មានអ្នកជួល ÷ បន្ទប់ទាំងអស់ រាប់បញ្ចូលបន្ទប់កំពុងជួសជុល។",
    },
    empty: { en: "No properties yet.", km: "មិនទាន់មានអគារទេ។" },
    roles: everyone,
    ready: true,
  },
  {
    key: "room-assignment-history",
    group: "rooms",
    title: { en: "Room Assignment History", km: "ប្រវត្តិការចាត់បន្ទប់" },
    description: {
      en: "All move-ins and move-outs within a date range.",
      km: "ការចូលនៅ និងចាកចេញទាំងអស់ ក្នុងចន្លោះកាលបរិច្ឆេទ។",
    },
    route: "/reports/room-assignment-history",
    filters: [
      property,
      { kind: "dates", start: "year" },
      { kind: "action", choices: actionChoices },
    ],
    empty: {
      en: "No records for these filters.",
      km: "មិនមានទិន្នន័យសម្រាប់លក្ខខណ្ឌនេះទេ។",
    },
    roles: everyone,
    ready: true,
  },
  {
    key: "monthly-billing",
    group: "billing",
    title: { en: "Monthly Billing Report", km: "របាយការណ៍វិក្កយបត្រប្រចាំខែ" },
    description: {
      en: "Invoices issued for a billing period.",
      km: "វិក្កយបត្រដែលបានចេញសម្រាប់ខែនីមួយៗ។",
    },
    route: "/reports/monthly-billing",
    filters: [
      property,
      { kind: "month" },
      { kind: "status", choices: paymentChoices },
    ],
    empty: {
      en: "No invoices match these filters.",
      km: "មិនមានវិក្កយបត្រត្រូវនឹងលក្ខខណ្ឌនេះទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "rental-income",
    group: "billing",
    title: { en: "Rental Income Report", km: "របាយការណ៍ចំណូលពីការជួល" },
    description: {
      en: "Billed charges versus collections per month.",
      km: "ប្រៀបធៀបទឹកប្រាក់ដែលបានចេញវិក្កយបត្រ និងប្រាក់ប្រមូលបាន តាមខែ។",
    },
    route: "/reports/rental-income",
    filters: [property, { kind: "months" }],
    empty: {
      en: "No billing data for these months.",
      km: "មិនមានទិន្នន័យវិក្កយបត្រសម្រាប់ខែទាំងនេះទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "security-deposits",
    group: "billing",
    title: { en: "Security Deposit Report", km: "របាយការណ៍ប្រាក់កក់" },
    description: {
      en: "Deposits received, applied, refunded and still held.",
      km: "ប្រាក់កក់ដែលបានទទួល បានកាត់ទូទាត់ បានសងវិញ និងនៅរក្សាទុក។",
    },
    route: "/reports/security-deposits",
    filters: [property, dates],
    empty: {
      en: "No deposits match these filters.",
      km: "មិនមានប្រាក់កក់ត្រូវនឹងលក្ខខណ្ឌនេះទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "collections",
    group: "collections",
    title: { en: "Collection Report", km: "របាយការណ៍ប្រមូលប្រាក់" },
    description: {
      en: "Payments received, in detail or summarized daily, monthly or yearly.",
      km: "ការបង់ប្រាក់ដែលបានទទួល លម្អិត ឬសង្ខេបតាមថ្ងៃ ខែ ឬឆ្នាំ។",
    },
    route: "/reports/collections",
    filters: [
      property,
      dates,
      {
        kind: "groupBy",
        choices: [
          choice("day", "Day", "ថ្ងៃ"),
          choice("month", "Month", "ខែ"),
          choice("year", "Year", "ឆ្នាំ"),
        ],
      },
    ],
    empty: {
      en: "No payments match these filters.",
      km: "មិនមានការបង់ប្រាក់ត្រូវនឹងលក្ខខណ្ឌនេះទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "outstanding-balances",
    group: "collections",
    title: {
      en: "Outstanding Balance Report",
      km: "របាយការណ៍ប្រាក់នៅជំពាក់",
    },
    description: {
      en: "Unpaid balances per tenant.",
      km: "ប្រាក់មិនទាន់បង់ តាមអ្នកជួលម្នាក់ៗ។",
    },
    route: "/reports/outstanding-balances",
    filters: [property, tenant],
    empty: {
      en: "No outstanding balances.",
      km: "មិនមានប្រាក់នៅជំពាក់ទេ។",
    },
    roles: managers,
    ready: true,
  },
  {
    key: "overdue-payments",
    group: "collections",
    title: { en: "Overdue Payment Report", km: "របាយការណ៍បង់ប្រាក់ហួសកំណត់" },
    description: {
      en: "Invoices past their due date with unpaid balances.",
      km: "វិក្កយបត្រហួសថ្ងៃកំណត់ ដែលនៅមានប្រាក់មិនទាន់បង់។",
    },
    route: "/reports/overdue-payments",
    filters: [
      property,
      {
        kind: "overdue",
        choices: [
          choice("1-30", "1–30 days", "1–30 ថ្ងៃ"),
          choice("31-60", "31–60 days", "31–60 ថ្ងៃ"),
          choice("61-90", "61–90 days", "61–90 ថ្ងៃ"),
          choice("91", "Over 90 days", "លើស 90 ថ្ងៃ"),
        ],
      },
    ],
    empty: {
      en: "No overdue invoices.",
      km: "មិនមានវិក្កយបត្រហួសកំណត់ទេ។",
    },
    roles: managers,
    ready: true,
  },
];

export const mayOpenReport = (
  report: Pick<ReportEntry, "roles">,
  roles: Iterable<PropertyRole>,
) => [...roles].some((role) => report.roles.includes(role));
