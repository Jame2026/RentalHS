"use client";
import { roomStatuses, roomStatus } from "@/shared/constants/statuses";
import { SearchBar } from "../../components/common/SearchBar";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PieChart, Pie } from "recharts";
import { summarize, type Rental } from "@/shared/schemas/room.schema";
import { PlusIcon } from "../../lib/icons";
import { useAuth } from "../../hooks/useAuth";
import { usePermissions } from "../../hooks/usePermissions";
import { usePagination } from "../../hooks/usePagination";
import { Button } from "../../components/ui/Button";
import { Alert } from "../../components/ui/Alert";
import { Pagination } from "../../components/ui/Pagination";
import { CurrencyDisplay } from "../../components/common/CurrencyDisplay";
import { EmptyState } from "../../components/common/EmptyState";
import {
  TenantDetails,
  TenantFilters,
  TenantTable,
  useTenants,
} from "../tenants";
import { UnitForm } from "../rooms/UnitForm";
import { downloadInvoice } from "../invoices/downloadInvoice";

export default function Dashboard({
  initial,
  view,
  initialStatus = "all",
}: {
  initial: Rental[];
  view: "dashboard" | "rooms" | "invoices";
  initialStatus?: string;
}) {
  const t = useTranslations();
  const { demo } = useAuth();
  const { canManage } = usePermissions();
  const rows = useTenants(initial);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [selected, setSelected] = useState("");
  const [adding, setAdding] = useState(false);
  const [pdfError, setPdfError] = useState(false);
  const { occupied, vacant, income } = summarize(rows);
  const listed = view === "invoices" ? rows.filter((r) => r.tenant) : rows;
  const matches = listed.filter(
    (row) =>
      (status === "all" || status === roomStatus(row.tenant)) &&
      [row.unit, row.tenant].some((s) =>
        s.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const { items, ...pagination } = usePagination(matches);
  const { setPage } = pagination;

  return (
    <>
      <div className="flex items-center justify-between flex-wrap gap-4 mb-7">
        <div>
          <h1 className="text-3xl">
            {t(view === "dashboard" ? "title" : view)}
          </h1>
          {demo && <p className="text-sm opacity-75 mt-2">{t("demo")}</p>}
        </div>
        {canManage && view !== "invoices" && (
          <Button className="btn-primary" onClick={() => setAdding(true)}>
            <PlusIcon className="size-5" />
            {t("add")}
          </Button>
        )}
      </div>
      {view === "dashboard" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-7">
          <div className="rounded-2xl bg-teal-900 p-6 text-white">
            <p>{t("income")}</p>
            <p className="mt-2 text-3xl font-semibold">
              <CurrencyDisplay amount={income} />
            </p>
          </div>
          {roomStatuses.map((key) => (
            <div key={key} className="panel p-6">
              <p className="opacity-75">{t(key)}</p>
              <p className="mt-2 text-3xl font-semibold">
                {key === "occupied" ? occupied : vacant}
              </p>
            </div>
          ))}
          <div className="panel p-5 flex items-center justify-between">
            <div>
              <p>{t("occupancy")}</p>
              <p className="mt-2 text-3xl font-semibold">
                {Math.round((100 * occupied) / (rows.length || 1))}%
              </p>
            </div>
            <PieChart width={76} height={76}>
              <Pie
                data={[
                  { value: occupied, fill: "#0d9488" },
                  { value: vacant || (!occupied ? 1 : 0), fill: "#e2e8f0" },
                ]}
                dataKey="value"
                innerRadius={25}
                outerRadius={36}
                isAnimationActive={false}
              />
            </PieChart>
          </div>
        </div>
      )}

      <section className="panel">
        <div className="p-5 flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-xl">
            {t("units")} ({listed.length})
          </h2>
          {view === "invoices" ? (
            <SearchBar
              value={query}
              onChange={(q) => {
                setQuery(q);
                setPage(1);
              }}
            />
          ) : (
            <TenantFilters
              query={query}
              status={status}
              onQuery={(q) => {
                setQuery(q);
                setPage(1);
              }}
              onStatus={(s) => {
                setStatus(s);
                setPage(1);
              }}
            />
          )}
        </div>
        {pdfError && <Alert>{t("pdf")}</Alert>}
        <TenantTable
          rows={items}
          onDetails={(row) => setSelected(row.id)}
          onDownload={(row) => {
            setPdfError(false);
            downloadInvoice(row, demo).catch(() => setPdfError(true));
          }}
        />
        {!items.length && <EmptyState>{t("empty")}</EmptyState>}
        <Pagination {...pagination} />
      </section>
      {adding && (
        <UnitForm
          rows={rows}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setStatus("all");
            setQuery("");
            setPage(1);
            setAdding(false);
          }}
        />
      )}
      {selected && (
        <TenantDetails id={selected} onClose={() => setSelected("")} />
      )}
    </>
  );
}
