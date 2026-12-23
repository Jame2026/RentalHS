"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  digitChoices,
  documentNumbersSchema,
  numberPreview,
  type DocumentNumberSetting,
  type DocumentNumberSettings,
} from "@/shared/schemas/document-number.schema";
import { localDate } from "@/shared/utils/date";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { PageHeader } from "@/frontend/components/layouts/PageHeader";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { BackLink } from "../../properties/components/BackLink";

const names = {
  tenant: "numTenant",
  contract: "numContract",
  invoice: "numInvoice",
  payment: "numPayment",
  receipt: "numReceipt",
} as const;

const columns = [
  "numType",
  "numPrefix",
  "numDigits",
  "numNext",
  "numPreview",
] as const;
// The column headings name the fields on wide screens.
const label = (text: string) => <span className="md:sr-only">{text}</span>;

type Draft = Omit<DocumentNumberSetting, "next"> & { next: string };
type Status = "numSaved" | "numConflict" | "numSaveError" | "numCheck";

const toDraft = (rows: DocumentNumberSetting[]): Draft[] =>
  rows.map((row) => ({ ...row, next: String(row.next) }));

export function NumberingEditor({
  initial,
}: {
  initial: DocumentNumberSettings;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [saved, setSaved] = useState(initial.numbers);
  const [draft, setDraft] = useState(() => toDraft(initial.numbers));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const today = localDate();

  const rows = draft.map((row) => ({ ...row, next: Number(row.next) }));
  const parsed = documentNumbersSchema.safeParse({ numbers: rows });
  const issues = parsed.success ? [] : parsed.error.issues;
  const problem = (index: number, field: string) =>
    issues.find((issue) => issue.path[1] === index && issue.path[2] === field);
  const goesBack = (index: number) => rows[index].next < saved[index].next;
  const valid = parsed.success && !rows.some((_, index) => goesBack(index));
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  function update(index: number, change: Partial<Draft>) {
    setDraft((current) =>
      current.map((row, at) => (at === index ? { ...row, ...change } : row)),
    );
    setStatus(null);
  }

  async function save() {
    if (!valid) return setStatus("numCheck");
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/v1/document-numbers", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          numbers: rows.map((row, index) => ({
            ...row,
            next: row.next === saved[index].next ? null : row.next,
          })),
        }),
      });
      if (response.status === 409) return setStatus("numConflict");
      if (!response.ok) return setStatus("numSaveError");
      const { numbers } = (await response.json()) as DocumentNumberSettings;
      setSaved(numbers);
      setDraft(toDraft(numbers));
      setStatus("numSaved");
    } catch {
      setStatus("numSaveError");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5">
      <BackLink href={`/${locale}/settings`} label="settings" />
      <PageHeader
        title={t("numTitle")}
        subtitle={t("numHint")}
        actions={
          <Button
            className="btn-primary"
            disabled={!dirty || busy || initial.sample}
            onClick={save}
          >
            {busy && <span className="loading loading-spinner loading-sm" />}
            {t("numSave")}
          </Button>
        }
      />
      {initial.sample && <Alert tone="info">{t("numDemo")}</Alert>}
      {status && (
        <Alert tone={status === "numSaved" ? "success" : "error"}>
          {t(status)}
        </Alert>
      )}
      <p className="text-sm text-secondary-text khmer-safe">{t("numNote")}</p>
      <fieldset disabled={busy} className="panel min-w-0 overflow-hidden">
        <table className="table block md:table">
          <thead className="hidden bg-base-200 md:table-header-group">
            <tr>
              {columns.map((key) => (
                <th key={key} scope="col" className="khmer-safe">
                  {t(key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {draft.map((row, index) => {
              const prefix = problem(index, "prefix");
              const next = problem(index, "next");
              return (
                <tr
                  key={row.kind}
                  className="grid gap-3 border-t border-base-300 p-4 first:border-t-0 md:table-row [&>*]:max-md:p-0"
                >
                  <th
                    scope="row"
                    className="text-base font-semibold text-base-content khmer-safe"
                  >
                    {t(names[row.kind])}
                  </th>
                  <td className="align-top">
                    <FormField
                      label={label(t("numPrefix"))}
                      error={
                        prefix &&
                        t(
                          prefix.message === "duplicate"
                            ? "numPrefixUsed"
                            : "numPrefixBad",
                        )
                      }
                    >
                      {(control) => (
                        <Input
                          {...control}
                          value={row.prefix}
                          maxLength={10}
                          autoComplete="off"
                          onChange={(event) =>
                            update(index, {
                              prefix: event.target.value.toUpperCase(),
                            })
                          }
                        />
                      )}
                    </FormField>
                  </td>
                  <td className="align-top">
                    <FormField label={label(t("numDigits"))}>
                      {(control) => (
                        <Select
                          {...control}
                          className="w-full"
                          value={row.digits}
                          onChange={(event) =>
                            update(index, {
                              digits: Number(event.target.value),
                            })
                          }
                        >
                          {digitChoices.map((digits) => (
                            <option key={digits} value={digits}>
                              {digits}
                            </option>
                          ))}
                        </Select>
                      )}
                    </FormField>
                  </td>
                  <td className="align-top">
                    <FormField
                      label={label(t("numNext"))}
                      error={
                        next
                          ? t("numNextBad")
                          : goesBack(index) &&
                            t("numNextBack", {
                              next: String(saved[index].next),
                            })
                      }
                    >
                      {(control) => (
                        <Input
                          {...control}
                          value={row.next}
                          inputMode="numeric"
                          maxLength={8}
                          autoComplete="off"
                          onChange={(event) =>
                            update(index, {
                              next: fromKhmerNumber(event.target.value).trim(),
                            })
                          }
                        />
                      )}
                    </FormField>
                  </td>

                  <td>
                    <span className="mr-2 text-secondary-text khmer-safe md:hidden">
                      {t("numPreview")}
                    </span>
                    <output className="text-base font-semibold whitespace-nowrap tabular-nums">
                      {prefix || next ? "—" : numberPreview(rows[index], today)}
                    </output>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </fieldset>
    </div>
  );
}
