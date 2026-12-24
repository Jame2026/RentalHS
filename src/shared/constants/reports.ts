import type {
  ReportChoice,
  ReportEntry,
  ReportFilter,
  ReportGroup,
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
  { key: "development", title: { en: "Development", km: "សម្រាប់អ្នកអភិវឌ្ឍ" } },
];

const managers: readonly PropertyRole[] = ["owner", "manager"];
const everyone: readonly PropertyRole[] = ["owner", "manager", "staff"];

const choice = (value: string, en: string, km: string): ReportChoice => ({
  value,
  label: { en, km },
});
const property: ReportFilter = { kind: "property" };
const tenant: ReportFilter = { kind: "tenant" };
const dates: ReportFilter = { kind: "dates" };

export const paymentChoices = [
  choice("unpaid", "Unpaid", "មិនទាន់បង់"),
  choice("partial", "Partly paid", "បង់មួយផ្នែក"),
  choice("paid", "Paid", "បានបង់"),
  choice("overdue", "Overdue", "ហួសកំណត់"),
];

export const demoReportKey = "sample";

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
          choice("current", "Current", "កំពុងជួល"),
          choice("waiting", "Without a room", "មិនទាន់មានបន្ទប់"),
          choice("former", "Moved out", "បានចាកចេញ"),
        ],
      },
    ],
    roles: managers,
    ready: false,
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
    roles: everyone,
    ready: false,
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
    roles: managers,
    ready: false,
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
    roles: managers,
    ready: false,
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
    roles: everyone,
    ready: false,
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
    roles: everyone,
    ready: false,
  },
  {
    key: "assignment-history",
    group: "rooms",
    title: { en: "Room Assignment History", km: "ប្រវត្តិការចាត់បន្ទប់" },
    description: {
      en: "All move-ins and move-outs within a date range.",
      km: "ការចូលនៅ និងចាកចេញទាំងអស់ ក្នុងចន្លោះកាលបរិច្ឆេទ។",
    },
    route: "/reports/assignment-history",
    filters: [
      property,
      dates,
      {
        kind: "action",
        choices: [
          choice("move_in", "Move in", "ចូលនៅ"),
          choice("transfer", "Transfer", "ប្តូរបន្ទប់"),
          choice("move_out", "Move out", "ចាកចេញ"),
        ],
      },
    ],
    roles: everyone,
    ready: false,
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
    roles: managers,
    ready: false,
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
    roles: managers,
    ready: false,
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
    roles: managers,
    ready: false,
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
    roles: managers,
    ready: false,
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
    roles: managers,
    ready: false,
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
    roles: managers,
    ready: false,
  },
  // Sample data that proves the layout. The API lists it in development only.
  {
    key: demoReportKey,
    group: "development",
    title: { en: "Sample Report", km: "របាយការណ៍គំរូ" },
    description: {
      en: "60 made-up payments that show the shared report layout.",
      km: "ការបង់ប្រាក់សាកល្បង 60 ដើម្បីបង្ហាញទម្រង់របាយការណ៍រួម។",
    },
    route: "/reports/" + demoReportKey,
    filters: [
      property,
      tenant,
      dates,
      { kind: "status", choices: paymentChoices },
    ],
    roles: managers,
    ready: true,
  },
];

export const mayOpenReport = (
  report: Pick<ReportEntry, "roles">,
  roles: Iterable<PropertyRole>,
) => [...roles].some((role) => report.roles.includes(role));
