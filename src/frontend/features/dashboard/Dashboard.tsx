"use client";
import { SearchBar } from "../../components/common/SearchBar";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import type { Rental, RoomInput } from "@/shared/schemas/room.schema";
import type { RoomFormOptions } from "@/shared/types/property.types";
import { PlusIcon } from "../../lib/icons";
import { useAuth } from "../../hooks/useAuth";
import { usePagination } from "../../hooks/usePagination";
import { Button } from "../../components/ui/Button";
import { Alert } from "../../components/ui/Alert";
import { Pagination } from "../../components/ui/Pagination";
import { EmptyState } from "../../components/common/EmptyState";
import {
  TenantDetails,
  TenantFilters,
  TenantTable,
  rentalsKey,
  useTenants,
} from "../tenants";
import { RoomList } from "../rooms/RoomList";
import { RoomForm } from "../rooms/RoomForm";
import { RoomExcelActions } from "../rooms/excel/RoomExcelActions";
import { downloadInvoice } from "../invoices/downloadInvoice";

export default function Dashboard({
  initial,
  view,
  initialStatus = "all",
  roomOptions,
}: {
  initial: Rental[];
  view: "rooms" | "invoices";
  initialStatus?: string;
  // Where the user may add rooms. Nowhere hides the button.
  roomOptions?: RoomFormOptions;
}) {
  const t = useTranslations();
  const { demo } = useAuth();
  const client = useQueryClient();
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const rows = useTenants(initial);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [selected, setSelected] = useState("");
  const [adding, setAdding] = useState<
    false | true | { values: RoomInput; manual: boolean }
  >(false);
  const [pdfError, setPdfError] = useState(false);
  const listed = view === "invoices" ? rows.filter((r) => r.tenant) : rows;
  const matches = listed.filter(
    (row) =>
      (status === "all" || status === row.status) &&
      [row.unit, row.tenant, row.tenantKm ?? "", row.property ?? "", row.type ?? ""].some((s) =>
        s.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const { items, ...pagination } = usePagination(matches);
  const { setPage } = pagination;

  return (
    <>
      <div className="flex items-center justify-between flex-wrap gap-4 mb-7">
        <div>
          <h1 className="text-3xl">{t(view)}</h1>
          {demo && <p className="text-sm opacity-75 mt-2">{t("demo")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view === "rooms" && (
            <RoomExcelActions
              rows={listed}
              options={roomOptions}
              apply={(data) => {
                if (roomOptions?.properties.length) setAdding(data);
              }}
            />
          )}
          {!!roomOptions?.properties.length && (
            <Button className="btn-primary" onClick={() => setAdding(true)}>
              <PlusIcon className="size-5" />
              {t("add")}
            </Button>
          )}
        </div>
      </div>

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
        {notice && (
          <div className="px-5 pb-5">
            <Alert tone="success">{notice}</Alert>
          </div>
        )}
        {pdfError && <Alert>{t("pdf")}</Alert>}
        {view === "rooms" ? (
          <RoomList
            rows={items}
            options={roomOptions}
            onDetails={setSelected}
            onChanged={(row, action, { sample, room }) => {
              setNotice(
                t(
                  sample
                    ? "propDemoSaved"
                    : action === "edit"
                      ? "roomSaved"
                      : "roomDeletedNotice",
                ),
              );
              if (sample) return;
              client.setQueryData<Rental[]>(rentalsKey, (previous) =>
                action === "delete"
                  ? previous?.filter(({ id }) => id !== row.id)
                  : previous?.map((item) =>
                      item.id === row.id ? { ...item, ...room } : item,
                    ),
              );
              router.refresh();
            }}
          />
        ) : (
          <TenantTable
            rows={items}
            onDetails={(row) => setSelected(row.id)}
            onDownload={(row) => {
              setPdfError(false);
              downloadInvoice(row, demo).catch(() => setPdfError(true));
            }}
          />
        )}
        {!items.length && <EmptyState>{t("empty")}</EmptyState>}
        <Pagination {...pagination} />
      </section>
      {adding && roomOptions && (
        <RoomForm
          options={roomOptions}
          initial={adding === true ? undefined : adding}
          onClose={() => setAdding(false)}
          onSaved={(room) => {
            client.setQueryData<Rental[]>(
              rentalsKey,
              (previous) => previous && [room, ...previous],
            );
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
