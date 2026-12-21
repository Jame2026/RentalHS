"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { depositStatuses } from "@/shared/types/deposit.types";
import { Button } from "@/frontend/components/ui/Button";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { MagnifyingGlassIcon } from "@/frontend/lib/icons";

export function DepositFilters({
  q: initialQ,
  status: initialStatus,
  onApply,
}: {
  q: string;
  status: string;
  onApply: (filters: { q: string; status: string }) => void;
}) {
  const t = useTranslations();
  const [q, setQ] = useState(initialQ);
  const [status, setStatus] = useState(initialStatus);
  return (
    <form
      role="search"
      className="flex flex-wrap gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onApply({ q: q.trim(), status });
      }}
    >
      <div className="w-full sm:w-64">
        <Input
          type="search"
          aria-label={t("depSearch")}
          placeholder={t("depSearch")}
          maxLength={80}
          value={q}
          onChange={(event) => setQ(event.target.value)}
        />
      </div>
      <Select
        className="w-full sm:w-48"
        aria-label={t("depColStatus")}
        value={status}
        onChange={(event) => setStatus(event.target.value)}
      >
        <option value="">{t("depAllStatuses")}</option>
        {depositStatuses.map((value) => (
          <option key={value} value={value}>
            {t("depStatus_" + value)}
          </option>
        ))}
      </Select>
      <Button type="submit" className="btn-primary">
        <MagnifyingGlassIcon aria-hidden="true" className="size-4" />
        {t("depFilter")}
      </Button>
      <Button
        className="border-base-300 bg-base-100"
        onClick={() => {
          setQ("");
          setStatus("");
          onApply({ q: "", status: "" });
        }}
      >
        {t("depReset")}
      </Button>
    </form>
  );
}
